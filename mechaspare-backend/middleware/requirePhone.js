// middleware/requirePhone.js
// Booking and offering need a confirmed phone number, so both sides can reach
// each other and fake accounts can't flood the map. Off in tests, and with
// REQUIRE_PHONE_VERIFICATION=false.

const User = require('../models/User');

const required = () => {
  if (process.env.REQUIRE_PHONE_VERIFICATION) return process.env.REQUIRE_PHONE_VERIFICATION !== 'false';
  return process.env.NODE_ENV !== 'test';
};

const requirePhoneVerified = async (req, res, next) => {
  try {
    if (!required() || req.user?.role === 'admin') return next();
    const user = await User.findById(req.user._id).select('phoneVerified').lean();
    if (user?.phoneVerified) return next();
    return res.status(403).json({
      code: 'PHONE_NOT_VERIFIED',
      message: 'Confirm your phone number first. We’ll text you a code.'
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = { requirePhoneVerified, phoneRequired: required };
