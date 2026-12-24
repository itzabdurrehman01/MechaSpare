// routes/errors.js
// The website reports its crashes here; admins see them with the server's own.
const express = require('express');
const rateLimit = require('express-rate-limit');
const { body, param } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const ErrorLog = require('../models/ErrorLog');
const { report } = require('../services/errorAlerts');
const EmailOutbox = require('../models/EmailOutbox');
const mailer = require('../services/mailer');

const router = express.Router();
const reportLimiter = rateLimit({ windowMs: 60 * 60_000, max: 10, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many reports' } });

// @route   POST /api/errors
// @access  Public
router.post('/', reportLimiter, [
  body('message').isString().trim().isLength({ min: 1, max: 1000 }),
  body('where').optional().isString().isLength({ max: 300 }),
  body('stack').optional().isString().isLength({ max: 6000 })
], validate, asyncHandler(async (req, res) => {
  await report({ source: 'website', message: req.body.message, where: req.body.where, stack: req.body.stack });
  res.status(202).json({ message: 'Thanks' });
}));

router.use(verifyToken, authorize('admin'));

router.get('/', asyncHandler(async (req, res) => {
  const [errors, open, emailsWaiting, lastFailed] = await Promise.all([
    ErrorLog.find({ resolved: req.query.status === 'resolved' }).sort({ lastAt: -1 }).limit(100).lean(),
    ErrorLog.countDocuments({ resolved: false }),
    EmailOutbox.countDocuments({ expiresAt: { $gt: new Date() } }),
    EmailOutbox.findOne({ expiresAt: { $gt: new Date() } }).sort({ updatedAt: -1 }).select('lastError').lean()
  ]);
  // Brevo refuses servers it hasn't seen; the admin approves the address there.
  const blockedAddress = /unrecognised IP address ([\da-f.:]*[\da-f])/i.exec(lastFailed?.lastError || '')?.[1] || null;
  res.json({ errors, open, emails: { waiting: emailsWaiting, blockedAddress } });
}));

// @route   POST /api/errors/emails/retry
// @desc    Try the emails that couldn't be sent again, now
router.post('/emails/retry', asyncHandler(async (req, res) => {
  res.json(await mailer.retryWaiting());
}));

router.put('/:id/resolve', [param('id').isMongoId()], validate, asyncHandler(async (req, res) => {
  const entry = await ErrorLog.findByIdAndUpdate(req.params.id, { $set: { resolved: true } });
  if (!entry) return res.status(404).json({ message: 'Problem not found' });
  return res.json({ message: 'Marked as fixed' });
}));

module.exports = router;
