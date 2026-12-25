// routes/push.js
// Devices register here to get notifications when MechaSpare isn't open.

const express = require('express');
const { body } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const push = require('../services/pushService');

const { say } = require('../utils/messages');

const router = express.Router();

// @route   GET /api/push/config
// @desc    What this server can send, and the public key browsers subscribe with
router.get('/config', (req, res) => {
  res.json({ ...push.status(), vapidPublicKey: push.getVapidPublicKey() });
});

// @route   POST /api/push/subscribe
// @desc    Turn on notifications for this device
router.post('/subscribe', verifyToken, [
  body('kind').isIn(['web', 'fcm', 'apns']).withMessage('kind must be web, fcm or apns'),
  body('subscription.endpoint').if(body('kind').equals('web'))
    .isURL({ protocols: ['https'], require_tld: false }).withMessage('A browser push subscription is required'),
  body('subscription.keys.p256dh').if(body('kind').equals('web')).isString().isLength({ min: 20, max: 200 }),
  body('subscription.keys.auth').if(body('kind').equals('web')).isString().isLength({ min: 8, max: 100 }),
  body('token').if(body('kind').not().equals('web'))
    .isString().isLength({ min: 20, max: 4096 }).withMessage('A device token is required')
], validate, asyncHandler(async (req, res) => {
  const { kind, subscription, token } = req.body;
  await push.subscribe(req.user._id, { kind, subscription, token, userAgent: req.get('user-agent') });
  res.status(201).json({ message: 'Notifications are on for this device' });
}));

// @route   POST /api/push/unsubscribe
// @desc    Turn off notifications for this device (also used on log out)
router.post('/unsubscribe', verifyToken, [
  body('key').isString().isLength({ min: 20, max: 4096 })
], validate, asyncHandler(async (req, res) => {
  await push.unsubscribe(req.user._id, req.body.key);
  res.json({ message: 'Notifications are off for this device' });
}));

// @route   POST /api/push/test
// @desc    Send a test notification to every device of the signed-in user
router.post('/test', verifyToken, asyncHandler(async (req, res) => {
  const delivered = await push.notifyUser(req.user._id, {
    title: say('Notifications are working'),
    body: say('You’ll hear from MechaSpare here about offers, your mechanic and your orders.'),
    url: '/settings',
    tag: 'test'
  });
  res.json({ delivered });
}));

module.exports = router;
