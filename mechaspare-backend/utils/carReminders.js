// utils/carReminders.js
// Sends due car reminders (oil change etc.) as notifications, once.
const Reminder = require('../models/Reminder');

const DAY = 86400_000;
const USUAL_KM_A_DAY = 1000 / 30; // until two readings show how much this car is driven
const TWO_YEARS = 730;

/** Kilometres a day, from the first and last reading when they're at least two weeks apart. */
const { say } = require('./messages');

const kmPerDay = (readings) => {
  const [first, last] = [readings[0], readings[readings.length - 1]];
  const days = (new Date(last.at) - new Date(first.at)) / DAY;
  return days >= 14 ? Math.min(500, Math.max(5, (last.km - first.km) / days)) : USUAL_KM_A_DAY;
};

/** When the car should reach `dueKm`, from its readings (oldest first). */
const dateForKm = (readings, dueKm) => {
  const last = readings[readings.length - 1];
  const days = Math.min(TWO_YEARS, Math.max(0, (dueKm - last.km) / kmPerDay(readings)));
  return new Date(new Date(last.at).getTime() + days * DAY);
};

const sendDue = async () => {
  const push = require('../services/pushService');
  const due = await Reminder.find({ sentAt: null, dueDate: { $lte: new Date() } }).limit(200);
  for (const r of due) {
    const claimed = await Reminder.updateOne({ _id: r._id, sentAt: null }, { $set: { sentAt: new Date() } });
    if (!claimed.modifiedCount) continue;
    push.toUser(r.user, { title: say('{label}: {notes}', { label: say(r.title), notes: r.vehicle }), body: r.dueKm ? say('Your car should be close to {km} km. Check the meter, then book a mechanic to come to you.', { km: r.dueKm.toLocaleString('en-US') }) : say('Book a mechanic to come to you, or shop the parts.'), url: '/garage', tag: `reminder-${r._id}` });
  }
  return due.length;
};

const scheduleCarReminders = (logger = console) => {
  if (process.env.NODE_ENV === 'test') return null;
  const run = () => sendDue().catch((err) => logger.error(`Car reminders failed: ${err.message}`));
  setTimeout(run, 30_000);
  return setInterval(run, 30 * 60_000);
};

module.exports = { dateForKm, kmPerDay, sendDue, scheduleCarReminders };
