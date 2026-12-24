// routes/twoFactor.js
// Admins turn two-step sign-in on and off. The sign-in check itself is in routes/auth.js.
// Wrong passwords answer 400, not 401: a 401 would sign the admin out.
const express = require('express');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const User = require('../models/User');
const twoFactor = require('../services/twoFactorAuthService');

const router = express.Router();
router.use(verifyToken, authorize('admin'));

router.get('/', asyncHandler(async (req, res) => res.json(await twoFactor.status(req.user._id))));

router.use(rateLimit({ windowMs: 15 * 60_000, max: process.env.NODE_ENV === 'production' ? 20 : 1000, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many tries. Please wait a few minutes.' } }));

const checkPassword = [
  body('password').isString().notEmpty().withMessage('Enter your password'),
  validate,
  asyncHandler(async (req, res, next) => {
    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await user.comparePassword(req.body.password))) return res.status(400).json({ message: 'That password is not correct' });
    return next();
  })
];

router.post('/setup', checkPassword, asyncHandler(async (req, res) => {
  const setup = await twoFactor.begin(req.user);
  if (!setup) return res.status(400).json({ message: 'Two-step sign-in is already on' });
  return res.json(setup);
}));

router.post('/enable', [body('code').isString().notEmpty()], validate, asyncHandler(async (req, res) => {
  const backupCodes = await twoFactor.enable(req.user._id, req.body.code);
  if (!backupCodes) return res.status(400).json({ message: 'That code didn’t match. Check the newest code in your app.' });
  return res.json({ backupCodes });
}));

router.post('/disable', checkPassword, [body('code').isString().notEmpty().withMessage('Enter a code from your app')], validate, asyncHandler(async (req, res) => {
  const check = await twoFactor.verify(req.user._id, req.body.code);
  if (!check.ok) return res.status(400).json({ message: check.locked ? 'Too many wrong codes. Try again in 15 minutes.' : 'That code didn’t match, or was already used. Wait for the next one.' });
  await twoFactor.disable({ _id: req.user._id });
  return res.json({ message: 'Two-step sign-in is off' });
}));

module.exports = router;
