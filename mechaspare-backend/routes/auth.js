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
const twoFactor = require('../services/twoFactorAuthService');
const { phoneRequired } = require('../middleware/requirePhone');

const router = express.Router();

// Use centralized validation
const { register: registerValidation, login: loginValidation } = authValidations;

// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public
router.post('/register', registerValidation, validate, asyncHandler(async (req, res) => {
  const { name, email, password, phone, role = 'customer' } = req.body;

  // Normalize email
  const normalizedEmail = email.toLowerCase().trim();

  // Check if user already exists
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    return badRequest(res, 'An account with this email already exists. Please login instead.');
  }

  // Validate role
  if (!['customer', 'mechanic'].includes(role)) {
    return badRequest(res, 'Invalid role. Must be either customer or mechanic.');
  }

  // Invited by a friend? (customers only; unknown codes are ignored)
  let referredBy;
  if (role === 'customer' && typeof req.body.referralCode === 'string' && /^[A-Za-z0-9]{3,12}$/.test(req.body.referralCode)) {
    const inviter = await User.findOne({ referralCode: req.body.referralCode.toUpperCase() }).select('_id');
    referredBy = inviter?._id;
  }

  // Create user
  const user = new User({
    name: name.trim(),
    email: normalizedEmail,
    password,
    phone: phone.trim(),
    role,
    referredBy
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
    subject: 'Confirm your MechaSpare email',
    html: mailer.template({
      heading: 'Welcome to MechaSpare',
      greeting: user.name,
      lines: ['Confirm that this is your email address, so we can reach you about your jobs and orders.'],
      button: { label: 'Confirm my email', path: `/verify-email?token=${user.verificationToken}` },
      footnote: 'Didn’t sign up? You can ignore this email.'
    })
  });

  // If registering as mechanic, create mechanic profile
  if (role === 'mechanic') {
    try {
      const mechanic = new Mechanic({
        user: user._id,
        licenseNumber: req.body.licenseNumber || `PENDING-${Date.now()}`,
        specialties: req.body.specialties || [],
        experience: req.body.experience ?? 0,
        hourlyRate: req.body.hourlyRate ?? 0,
        minPrice: req.body.minPrice ?? 0
      });
      await mechanic.save();
    } catch (mechanicError) {
      // Log but don't fail registration if mechanic profile creation fails
      console.error('Mechanic profile creation failed:', mechanicError);
    }
  }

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

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login', loginValidation, validate, asyncHandler(async (req, res) => {
  const { email, password, role } = req.body;

  // Find user by email (check role separately)
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) {
    return unauthorized(res, 'Invalid email or password');
  }

  // Customers and mechanics must pick the matching tab; admins can sign in from either.
  if (role && role !== 'admin' && user.role !== role && user.role !== 'admin') {
    return unauthorized(res, `This account is registered as a ${user.role}. Please switch to the ${user.role} tab.`);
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

  // The admin sign-in page only admits admins. Checked after the password so
  // it can't be used to find out which emails have accounts.
  if (role === 'admin' && user.role !== 'admin') {
    return unauthorized(res, "This account doesn't have admin access.");
  }

  // Two-step sign-in: the password was right, now ask for the code.
  if (user.twoFactorEnabled) {
    if (!req.body.code) return res.status(401).json({ success: false, twoFactorRequired: true, message: 'Enter the 6-digit code from your authenticator app.' });
    const check = await twoFactor.verify(user._id, req.body.code);
    if (!check.ok) {
      return res.status(401).json({
        success: false,
        twoFactorRequired: true,
        message: check.locked ? 'Too many wrong codes. Try again in 15 minutes.' : 'That code didn’t match, or was already used. Wait for the next one.'
      });
    }
  }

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

// Forgot password
router.post('/forgot-password', [
  body('email').isEmail().withMessage('Valid email required')
], validate, asyncHandler(async (req, res) => {
  const email = String(req.body.email).toLowerCase().trim();
  const user = await User.findOne({ email });
  if (!user) return res.json({ message: 'If that email exists, a reset link was sent' });
  user.resetPasswordToken = crypto.randomBytes(24).toString('hex');
  user.resetPasswordExpire = new Date(Date.now() + 60 * 60 * 1000);
  await user.save();
  // Same response either way, so the endpoint doesn't reveal which emails exist.
  await mailer.sendQuietly({
    to: user.email,
    validFor: 60 * 60 * 1000, // the link stops working after an hour
    subject: 'Reset your MechaSpare password',
    html: mailer.template({
      heading: 'Choose a new password',
      greeting: user.name,
      lines: ['Someone asked to reset the password for your MechaSpare account. Use this button within 1 hour to choose a new one.'],
      button: { label: 'Choose a new password', path: `/reset-password?token=${user.resetPasswordToken}` },
      footnote: 'Didn’t ask for this? Ignore this email and your password stays the same.'
    })
  });
  res.json({ message: 'If that email exists, a reset link was sent' });
}));

// Reset password
router.post('/reset-password', [
  body('token').isLength({ min: 10 }).withMessage('Reset token is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
], validate, asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const user = await User.findOne({ resetPasswordToken: token, resetPasswordExpire: { $gt: new Date() } }).select('+password');
  if (!user) return res.status(400).json({ message: 'Invalid or expired reset token' });
  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();
  res.json({ message: 'Password reset successfully' });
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
  await user.save();
  res.json({ message: 'Password changed' });
}));

module.exports = router;