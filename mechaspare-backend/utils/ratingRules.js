// utils/ratingRules.js — what happens when a mechanic's rating gets low.
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const push = require('../services/pushService');
const { say } = require('./messages');

const AFTER_JOBS = 20;
const WARN_BELOW = 4.2;
const STOP_BELOW = 3.8;
const MONTH = 30 * 86400_000;

/** After a new rating. `mechanic` is saved already. */
const check = async (mechanic, io) => {
  const { average, count } = mechanic.rating;
  if (count < AFTER_JOBS || average >= WARN_BELOW) return null;
  const userId = mechanic.user._id || mechanic.user;
  const user = await User.findById(userId).select('name bookingPause').lean();
  // An admin let them carry on, so they get some time to improve.
  const given = user?.bookingPause?.forgivenAt && Date.now() - user.bookingPause.forgivenAt < MONTH;
  if (average < STOP_BELOW && !given) {
    const rules = require('./jobRules');
    await rules.pause(userId, rules.UNTIL_REVIEWED(), 'rating');
    await Mechanic.updateOne({ _id: mechanic._id }, { $set: { 'availability.isAvailable': false } });
    await require('./offers').withdrawOffers(io, mechanic._id);
    push.toUser(userId, { title: say('Your account is on hold'), body: say('Your rating is below {stars}, so our team is looking at your account. We’ll contact you.', { stars: STOP_BELOW }), url: '/mechanic/reviews', tag: 'rating' });
    require('./notifyAdmins').notifyAdmins({ title: 'A mechanic’s rating is very low', body: `${user?.name || 'A mechanic'} has ${average.toFixed(1)} stars from ${count} ratings and can’t take jobs until you decide.`, url: '/admin/problems', tag: `rating-${mechanic._id}`, button: 'Look at the account' }).catch(() => {});
    return 'stopped';
  }
  if (mechanic.ratingWarnedAt && Date.now() - mechanic.ratingWarnedAt < MONTH) return null;
  await Mechanic.updateOne({ _id: mechanic._id }, { $set: { ratingWarnedAt: new Date() } });
  push.toUser(userId, { title: say('Your rating is getting low'), body: say('Read what customers said. Below {stars} stars, your account is put on hold.', { stars: STOP_BELOW }), url: '/mechanic/reviews', tag: 'rating' });
  return 'warned';
};

module.exports = { check, WARN_BELOW, STOP_BELOW, AFTER_JOBS };
