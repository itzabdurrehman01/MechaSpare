// utils/referrals.js
// Invite a friend: when the new customer finishes their first paid job or
// order, both get MechaSpare credit (Settings.referralReward), once.

const crypto = require('crypto');
const User = require('../models/User');
const Settings = require('../models/Settings');

const ensureReferralCode = async (userId) => {
  const user = await User.findById(userId).select('referralCode name');
  if (user.referralCode) return user.referralCode;
  const base = (user.name || 'MS').replace(/[^A-Za-z]/g, '').slice(0, 5).toUpperCase() || 'MS';
  for (let i = 0; i < 5; i += 1) {
    const code = `${base}${crypto.randomInt(100, 9999)}`;
    const taken = await User.exists({ referralCode: code });
    if (!taken) {
      await User.updateOne({ _id: userId, referralCode: { $exists: false } }, { $set: { referralCode: code } });
      return (await User.findById(userId).select('referralCode')).referralCode;
    }
  }
  throw new Error('Could not create a referral code');
};

/** Call when a customer's job or order is paid. Rewards both sides the first time. */
const maybeRewardReferral = async (customerId) => {
  try {
    const claimed = await User.findOneAndUpdate(
      { _id: customerId, referredBy: { $ne: null }, referralRewarded: { $ne: true } },
      { $set: { referralRewarded: true } },
      { returnDocument: 'after' }
    ).select('referredBy name');
    if (!claimed) return false;
    const { referralReward } = await Settings.current();
    if (!(referralReward > 0)) return true;
    await User.updateOne({ _id: customerId }, { $inc: { credit: referralReward } });
    await User.updateOne({ _id: claimed.referredBy }, { $inc: { credit: referralReward } });
    const push = require('../services/pushService');
    const { say, firstName } = require('./messages');
    const price = `PKR ${referralReward.toLocaleString('en-US')}`;
    push.toUser(customerId, { title: say('You got {price} credit', { price }), body: say('Thanks for joining through a friend. Use it on spare parts.'), url: '/settings', tag: 'referral' });
    push.toUser(claimed.referredBy, { title: say('You got {price} credit', { price }), body: say('{name} finished their first booking. Thanks for inviting them!', { name: firstName(claimed.name, 'Your friend') }), url: '/settings', tag: 'referral' });
    return true;
  } catch (err) {
    return false;
  }
};

module.exports = { ensureReferralCode, maybeRewardReferral };
