// utils/scheduledJobs.js
// Bookings made for later: remind both sides 30 minutes before.

const ServiceRequest = require('../models/ServiceRequest');
const Mechanic = require('../models/Mechanic');
const { say, sayIssue } = require('./messages');

const remindUpcoming = async () => {
  const push = require('../services/pushService');
  const now = Date.now();
  const due = await ServiceRequest.find({
    isScheduled: true,
    scheduleReminderSent: { $ne: true },
    status: { $in: ['assigned', 'accepted'] },
    scheduleDate: { $gt: new Date(now), $lte: new Date(now + 35 * 60_000) }
  }).select('customer mechanic scheduleDate issue location');
  for (const job of due) {
    const claimed = await ServiceRequest.updateOne({ _id: job._id, scheduleReminderSent: { $ne: true } }, { $set: { scheduleReminderSent: true } });
    if (!claimed.modifiedCount) continue;
    const min = Math.max(1, Math.round((job.scheduleDate.getTime() - now) / 60_000));
    push.toUser(job.customer, { title: say('Your mechanic is booked in {min} min', { min }), body: say('They’ll set off soon. You can track them on the map.'), url: `/track/${job._id}`, tag: `job-${job._id}` });
    const m = await Mechanic.findById(job.mechanic).select('user').lean();
    if (m) push.toUser(m.user, { title: say('Booked job in {min} min', { min }), body: say('{issue} at {place}. Time to head over.', { issue: sayIssue(job.issue, 'Job'), place: job.location?.address || say('the pinned location') }), url: '/mechanic/jobs', tag: `job-${job._id}` });
  }
  return due.length;
};

const scheduleReminders = (logger = console) => {
  if (process.env.NODE_ENV === 'test') return null;
  return setInterval(() => remindUpcoming().catch((err) => logger.error(`Booking reminders failed: ${err.message}`)), 5 * 60_000);
};

/** Free repairs nobody answered go to an admin. */
const scheduleGuarantees = (logger = console) => {
  if (process.env.NODE_ENV === 'test') return null;
  return setInterval(() => require('./jobRules').escalateGuarantees().catch((err) => logger.error(`Checking free repairs failed: ${err.message}`)), 60 * 60_000);
};

/** Requests nobody answered are sent further out, even if the customer closed the page. */
const scheduleWiderSearch = (io, logger = console) => {
  if (process.env.NODE_ENV === 'test') return null;
  return setInterval(() => require('./jobDispatch').widenWaiting(io).catch((err) => logger.error(`Widening searches failed: ${err.message}`)), 60_000);
};

module.exports = { remindUpcoming, scheduleReminders, scheduleGuarantees, scheduleWiderSearch };
