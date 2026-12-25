// routes/phone.js
// Confirm a phone number with a texted 6-digit code.

const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const PhoneCode = require('../models/PhoneCode');
const User = require('../models/User');
const sms = require('../services/smsService');

const router = express.Router();

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;
const MAX_SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;
const isProduction = () => process.env.NODE_ENV === 'production';

const hash = (code, userId) => crypto.createHash('sha256').update(`${userId}:${code}:${process.env.JWT_SECRET || ''}`).digest('hex');

// Per person and per IP, on top of the per-number limits below.
const codeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: isProduction() ? 10 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many codes requested. Try again in an hour.' }
});

// @route   POST /api/auth/phone/send-code
// @desc    Text a code to the signed-in person's phone number
router.post('/send-code', verifyToken, codeLimiter, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('phone phoneVerified');
  if (!user?.phone) return res.status(400).json({ message: 'Add a phone number to your account first.' });
  if (user.phoneVerified) return res.json({ message: 'Your phone number is already confirmed.', alreadyVerified: true });

  const phone = sms.toE164(user.phone);
  // One person, one account: a number can only be confirmed once.
  if (await User.exists({ _id: { $ne: user._id }, isActive: true, phoneVerified: true, phone: { $regex: `${phone.slice(-10)}$` } })) {
    return res.status(409).json({ message: 'This number is already confirmed on another account. Log in to that one, or use another number.' });
  }
  const last = await PhoneCode.findOne({ user: user._id }).sort({ createdAt: -1 });
  if (last && Date.now() - last.createdAt.getTime() < RESEND_AFTER_MS) {
    const wait = Math.ceil((RESEND_AFTER_MS - (Date.now() - last.createdAt.getTime())) / 1000);
    return res.status(429).json({ message: `Wait ${wait} seconds before asking for another code.`, retryAfter: wait });
  }
  const sentThisHour = await PhoneCode.countDocuments({ phone, createdAt: { $gt: new Date(Date.now() - 3600_000) } });
  if (sentThisHour >= MAX_SENDS_PER_HOUR) {
    return res.status(429).json({ message: 'Too many codes sent to this number. Try again in an hour.' });
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await PhoneCode.deleteMany({ user: user._id });
  await PhoneCode.create({ user: user._id, phone, codeHash: hash(code, user._id), expiresAt: new Date(Date.now() + CODE_TTL_MS) });

  try {
    await sms.sendSms(phone, `${code} is your MechaSpare code. It expires in 10 minutes. Don't share it with anyone.`);
  } catch (err) {
    await PhoneCode.deleteMany({ user: user._id });
    return res.status(503).json({ message: 'We couldn’t send the text right now. Please try again shortly.' });
  }

  const masked = `${phone.slice(0, 5)}*****${phone.slice(-2)}`;
  res.json({
    message: `Code sent to ${masked}`,
    sentTo: masked,
    expiresIn: CODE_TTL_MS / 1000,
    resendIn: RESEND_AFTER_MS / 1000,
    // Local development only: the code is printed instead of texted, so show it.
    ...(sms.provider() === 'console' && !isProduction() ? { devCode: code } : {})
  });
}));

// @route   POST /api/auth/phone/verify
// @desc    Confirm the phone number with the texted code
router.post('/verify', verifyToken, [
  body('code').trim().matches(/^\d{6}$/).withMessage('Enter the 6-digit code from the text')
], validate, asyncHandler(async (req, res) => {
  const record = await PhoneCode.findOne({ user: req.user._id }).sort({ createdAt: -1 });
  if (!record || record.expiresAt < new Date()) {
    return res.status(400).json({ message: 'That code has expired. Ask for a new one.' });
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    return res.status(429).json({ message: 'Too many wrong codes. Ask for a new one.' });
  }
  const ok = crypto.timingSafeEqual(Buffer.from(hash(req.body.code, req.user._id)), Buffer.from(record.codeHash));
  if (!ok) {
    record.attempts += 1;
    await record.save();
    const left = MAX_ATTEMPTS - record.attempts;
    return res.status(400).json({ message: left > 0 ? `That code isn’t right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Ask for a new one.' });
  }

  // The number must still be the one the code was sent to.
  const user = await User.findById(req.user._id);
  if (sms.toE164(user.phone) !== record.phone) {
    await PhoneCode.deleteMany({ user: user._id });
    return res.status(400).json({ message: 'Your number changed. Ask for a new code.' });
  }
  user.phoneVerified = true;
  user.phoneVerifiedAt = new Date();
  await user.save();
  await PhoneCode.deleteMany({ user: user._id });
  res.json({ message: 'Phone number confirmed', phoneVerified: true });
}));

module.exports = router;
