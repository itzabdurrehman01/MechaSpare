const express = require('express');
const { body } = require('express-validator');
const { generateToken, verifyToken } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const { authValidations } = require('../middleware/validation');
const { successResponse, created, badRequest, unauthorized } = require('../middleware/response');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const crypto = require('crypto');
const mailer = require('../services/mailer');
const { say, languageOf, LANGUAGES } = require('../utils/messages');
const twoFactor = require('../services/twoFactorAuthService');
const { phoneRequired } = require('../middleware/requirePhone');

const router = express.Router();

// Use centralized validation
const { register: registerValidation, login: loginValidation } = authValidations;

// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public
router.post('/register', registerValidation, validate, asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;

  // Normalize email
  const normalizedEmail = email.toLowerCase().trim();

  // Check if user already exists
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    return badRequest(res, 'An account with this email already exists. Please login instead.');
  }

  // Invited by a friend? (unknown codes are ignored)
  let referredBy;
  if (typeof req.body.referralCode === 'string' && /^[A-Za-z0-9]{3,12}$/.test(req.body.referralCode)) {
    const inviter = await User.findOne({ referralCode: req.body.referralCode.toUpperCase() }).select('_id');
    referredBy = inviter?._id;
  }

  // Create user
  const user = new User({
    name: name.trim(),
    email: normalizedEmail,
    password,
    phone: phone.trim(),
    // Always a customer. Mechanics apply afterwards and an admin approves them,
    // so a role sent by the browser or an older app is ignored.
    role: 'customer',
    wantsToBeMechanic: req.body.role === 'mechanic' || undefined,
    referredBy,
    preferences: { language: LANGUAGES.includes(req.body.language) ? req.body.language : 'en' }
  });

  try {
    await user.save();
  } catch (error) {
    // Handle duplicate email error (race condition)
    if (error.code === 11000) {
      return badRequest(res, 'An account with this email already exists. Please login instead.');
    }
    throw error;
  }

  // Email verification token
  user.verificationToken = crypto.randomBytes(24).toString('hex');
  await user.save();

  // Send verification email (dev: log only if no SMTP configured)
  // A failed email never fails the sign-up.
  await mailer.sendQuietly({
    to: user.email,
    ...mailer.letter(languageOf(user), {
      subject: say('Confirm your MechaSpare email'),
      heading: say('Welcome to MechaSpare'),
      greeting: user.name,
      lines: [say('Confirm that this is your email address, so we can reach you about your jobs and orders.')],
      button: { label: say('Confirm my email'), path: `/verify-email?token=${user.verificationToken}` },
      footnote: say('Didn’t sign up? You can ignore this email.')
    })
  });

  // Generate token
  const token = generateToken(user._id);

  return created(res, {
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      phoneVerified: !!user.phoneVerified,
      phoneRequired: phoneRequired(),
      role: user.role,
      isVerified: user.isVerified
    }
  }, 'Account created successfully');
}));

// Two-step sign-in: the first step was right, now ask for the authenticator code.
// Answers the request itself and returns true when the sign-in can't go on yet.
const stoppedByTwoStep = async (req, res, user) => {
  if (!user.twoFactorEnabled) return false;
  if (!req.body.code) {
    res.status(401).json({ success: false, twoFactorRequired: true, message: 'Enter the 6-digit code from your authenticator app.' });
    return true;
  }
  const check = await twoFactor.verify(user._id, req.body.code);
  if (!check.ok) {
    res.status(401).json({
      success: false,
      twoFactorRequired: true,
      message: check.locked ? 'Too many wrong codes. Try again in 15 minutes.' : 'That code didn’t match, or was already used. Wait for the next one.'
    });
  }
  return !check.ok;
};

const sendSignIn = (res, user) => {
  // Generate token
  const token = generateToken(user._id);

  // Return response in same format as register
  return res.json({
    success: true,
    message: 'Login successful',
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      phoneVerified: !!user.phoneVerified,
      phoneRequired: phoneRequired(),
      role: user.role,
      isVerified: user.isVerified,
      avatar: user.avatar
    },
    timestamp: new Date().toISOString()
  });
};

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login', loginValidation, validate, asyncHandler(async (req, res) => {
  const { email, password, role } = req.body;

  // Find user by email
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) {
    return unauthorized(res, 'Invalid email or password');
  }

  // Check if account is active
  if (!user.isActive) {
    return unauthorized(res, 'Account is deactivated. Please contact support.');
  }

  // Check password
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    return unauthorized(res, 'Invalid email or password');
  }

  // Customers and mechanics share one form; the account decides where they land.
  // The admin sign-in page only admits admins. Checked after the password so
  // it can't be used to find out which emails have accounts.
  if (role === 'admin' && user.role !== 'admin') {
    return unauthorized(res, "This account doesn't have admin access.");
  }

  if (await stoppedByTwoStep(req, res, user)) return undefined;
  return sendSignIn(res, user);
}));

// ---- Log in with a one-time code from an email, instead of the password ----
const CODE_FOR = 10 * 60 * 1000;
const SEND_AGAIN_AFTER = 60 * 1000;
const CODE_TRIES = 5; // in an hour, however many codes are asked for
const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
const hashCode = (kind, userId, code) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${kind}:${userId}:${code}`).digest('hex');

// @route   POST /api/auth/login-code  { email }
router.post('/login-code', [
  body('email').isString().bail().trim().isEmail().withMessage('Valid email required')
], validate, asyncHandler(async (req, res) => {
  // The same answer either way, so it doesn't reveal which emails have accounts.
  const answer = { message: 'If that email has an account, a code was sent' };
  const now = Date.now();
  const user = await User.findOne({ email: req.body.email.toLowerCase().trim(), isActive: { $ne: false } })
    .select('+loginCodeExpire +loginCodeTries +loginCodeTriesReset');
  // Pressed twice: the first email is already on its way.
  if (!user || user.loginCodeExpire - now > CODE_FOR - SEND_AGAIN_AFTER) return res.json(answer);
  const forget = !(user.loginCodeTriesReset > now);
  if (!forget && user.loginCodeTries >= CODE_TRIES) return res.json(answer); // a new code couldn't be used yet

  const code = newCode();
  await User.updateOne({ _id: user._id }, { $set: {
    loginCode: hashCode('login', user._id, code),
    loginCodeExpire: new Date(now + CODE_FOR),
    ...(forget ? { loginCodeTries: 0, loginCodeTriesReset: new Date(now + 60 * 60 * 1000) } : {})
  } });
  await mailer.sendQuietly({
    to: user.email,
    validFor: CODE_FOR,
    ...mailer.letter(languageOf(user), {
      subject: say('Your MechaSpare login code'),
      heading: say('Your login code'),
      greeting: user.name,
      lines: [say('Type this code to log in to MechaSpare. It works once, for 10 minutes.')],
      code,
      footnote: say('Didn’t try to log in? Ignore this email. Never give the code to anyone, not even MechaSpare staff.')
    })
  });
  return res.json(answer);
}));

// @route   POST /api/auth/login-code/verify  { email, emailCode, code? }  (code: authenticator app)
router.post('/login-code/verify', [
  body('email').isString().bail().trim().isEmail().withMessage('Valid email required'),
  body('emailCode').isString().bail().trim().matches(/^\d{6}$/).withMessage('Enter the 6-digit code from the email')
], validate, asyncHandler(async (req, res) => {
  // Counted before it's checked, so many guesses at once can't get past the limit.
  const user = await User.findOneAndUpdate(
    { email: req.body.email.toLowerCase().trim(), isActive: { $ne: false }, loginCodeExpire: { $gt: new Date() }, loginCodeTries: { $lt: CODE_TRIES } },
    { $inc: { loginCodeTries: 1 } }
  ).select('+loginCode');
  if (!user?.loginCode || user.loginCode !== hashCode('login', user._id, req.body.emailCode)) {
    return res.status(400).json({ message: 'That code is wrong or has expired. After 5 wrong tries, log in with your password or wait an hour.' });
  }
  if (await stoppedByTwoStep(req, res, user)) return undefined;
  // One use only, even if it's sent twice at the same moment. It also proves the email is theirs.
  const used = await User.updateOne(
    { _id: user._id, loginCode: user.loginCode },
    { $unset: { loginCode: 1, loginCodeExpire: 1, loginCodeTries: 1, loginCodeTriesReset: 1, verificationToken: 1 }, $set: { isVerified: true } }
  );
  if (!used.modifiedCount) return res.status(400).json({ message: 'That code was already used. Ask for a new one.' });
  user.isVerified = true;
  return sendSignIn(res, user);
}));

// @route   GET /api/auth/me
// @desc    Get current user
// @access  Private
router.get('/me', verifyToken, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  // If user is a mechanic, include mechanic profile
  let mechanicProfile = null;
  if (user.role === 'mechanic') {
    mechanicProfile = await Mechanic.findOne({ user: user._id });
  }

  res.json({
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      phoneVerified: !!user.phoneVerified,
      phoneRequired: phoneRequired(),
      role: user.role,
      isVerified: user.isVerified,
      avatar: user.avatar,
      location: user.location,
      preferences: user.preferences
    },
    mechanicProfile
  });
}));

// @route   POST /api/auth/logout
// @desc    Logout user (client-side token removal)
// @access  Private
router.post('/logout', verifyToken, (req, res) => {
  res.json({ message: 'Logout successful' });
});

// @route   POST /api/auth/refresh
// @desc    Refresh JWT token
// @access  Private
router.post('/refresh', verifyToken, (req, res) => {
  const token = generateToken(req.user._id);
  res.json({
    message: 'Token refreshed successfully',
    token
  });
});

// Email verification
router.post('/verify-email', [
  body('token').isLength({ min: 10 }).withMessage('Verification token is required')
], validate, asyncHandler(async (req, res) => {
  const { token } = req.body;
  const user = await User.findOne({ verificationToken: token });
  if (!user) return res.status(400).json({ message: 'Invalid verification token' });
  user.isVerified = true;
  user.verificationToken = undefined;
  await user.save();
  res.json({ message: 'Email verified successfully' });
}));

// ---- Forgotten password ----
// One email with a button (opens the website) and a 6-digit code (typed in the app). Both work for an hour.
const RESET_FOR = 60 * 60 * 1000;
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

// @route   POST /api/auth/forgot-password  { email }
router.post('/forgot-password', [
  body('email').isString().bail().trim().isEmail().withMessage('Valid email required')
], validate, asyncHandler(async (req, res) => {
  // The same answer either way, so it doesn't reveal which emails have accounts.
  const answer = { message: 'If that email exists, a reset link was sent' };
  const user = await User.findOne({ email: req.body.email.toLowerCase().trim(), isActive: { $ne: false } });
  if (!user) return res.json(answer);
  const running = user.resetPasswordExpire > new Date();
  // Pressed twice: the first email is already on its way.
  if (running && user.resetPasswordExpire - Date.now() > RESET_FOR - SEND_AGAIN_AFTER) return res.json(answer);

  const token = crypto.randomBytes(24).toString('hex');
  const code = newCode();
  await User.updateOne({ _id: user._id }, { $set: {
    resetPasswordToken: hashToken(token),
    resetPasswordCode: hashCode('reset', user._id, code),
    resetPasswordExpire: new Date(Date.now() + RESET_FOR),
    // Asking again doesn't give more guesses at the code.
    ...(running ? {} : { resetPasswordTries: 0 })
  } });
  await mailer.sendQuietly({
    to: user.email,
    validFor: RESET_FOR,
    ...mailer.letter(languageOf(user), {
      subject: say('Reset your MechaSpare password'),
      heading: say('Choose a new password'),
      greeting: user.name,
      lines: [say('Someone asked to reset the password for your MechaSpare account. Type this code where you asked for it, or use the button. Both work for 1 hour.')],
      code,
      button: { label: say('Choose a new password'), path: `/reset-password?token=${token}` },
      footnote: say('Didn’t ask for this? Ignore this email and your password stays the same. Never give the code to anyone.')
    })
  });
  return res.json(answer);
}));

// @route   POST /api/auth/reset-password  { password, token } or { password, email, code }
router.post('/reset-password', [
  body('password').isString().bail().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('token').if(body('code').not().exists()).isString().bail().isLength({ min: 10 }).withMessage('Reset token is required'),
  body('email').if(body('code').exists()).isString().bail().trim().isEmail().withMessage('Valid email required'),
  body('code').optional().isString().bail().trim().matches(/^\d{6}$/).withMessage('Enter the 6-digit code from the email')
], validate, asyncHandler(async (req, res) => {
  const { token, code, password } = req.body;
  const live = { resetPasswordExpire: { $gt: new Date() }, isActive: { $ne: false } };
  let user;
  if (code) {
    // Counted before it's checked, so many guesses at once can't get past the limit.
    user = await User.findOneAndUpdate(
      { ...live, email: req.body.email.toLowerCase().trim(), resetPasswordTries: { $lt: CODE_TRIES } },
      { $inc: { resetPasswordTries: 1 } }
    ).select('+resetPasswordCode');
    if (!user || user.resetPasswordCode !== hashCode('reset', user._id, code)) {
      return res.status(400).json({ message: 'That code is wrong or has expired. After 5 wrong tries, use the button in the email instead.' });
    }
  } else {
    user = await User.findOne({ ...live, resetPasswordToken: hashToken(token) });
    if (!user) return res.status(400).json({ message: 'This link has expired or was already used. Ask for a new one.' });
  }
  // One use only, even if it's sent twice at the same moment.
  const used = await User.updateOne(
    { _id: user._id, resetPasswordToken: user.resetPasswordToken },
    { $unset: { resetPasswordToken: 1, resetPasswordCode: 1, resetPasswordExpire: 1, resetPasswordTries: 1 } }
  );
  if (!used.modifiedCount) return res.status(400).json({ message: 'This link has expired or was already used. Ask for a new one.' });
  const fresh = await User.findById(user._id).select('+password');
  fresh.password = password; // hashed by the pre-save hook
  fresh.passwordChangedAt = new Date();
  await fresh.save();
  req.app.get('io')?.in(`user-${user._id}`).disconnectSockets(true); // open screens elsewhere
  return res.json({ message: 'Password reset successfully' });
}));

// @route   PUT /api/auth/change-password
// @desc    Change password while signed in
// @access  Private
router.put('/change-password', verifyToken, [
  body('currentPassword').notEmpty().withMessage('Enter your current password'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
], validate, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!user) return res.status(404).json({ message: 'User not found' });

  const ok = await user.comparePassword(req.body.currentPassword);
  if (!ok) return res.status(400).json({ message: 'Your current password is not correct' });
  if (req.body.currentPassword === req.body.newPassword) {
    return res.status(400).json({ message: 'Choose a password you haven’t used here before' });
  }

  user.password = req.body.newPassword; // hashed by the pre-save hook
  user.passwordChangedAt = new Date();
  await user.save();
  // Every other device is signed out; this one gets a new sign-in.
  res.json({ message: 'Password changed', token: generateToken(user._id) });
}));

module.exports = router;