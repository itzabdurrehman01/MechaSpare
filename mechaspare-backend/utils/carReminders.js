// utils/carReminders.js
// Sends due car reminders (oil change etc.) as notifications, once.
const Reminder = require('../models/Reminder');

const sendDue = async () => {
  const push = require('../services/pushService');
  const due = await Reminder.find({ sentAt: null, dueDate: { $lte: new Date() } }).limit(200);
  for (const r of due) {
    const claimed = await Reminder.updateOne({ _id: r._id, sentAt: null }, { $set: { sentAt: new Date() } });
    if (!claimed.modifiedCount) continue;
    push.toUser(r.user, { title: `${r.title}: ${r.vehicle}`, body: 'Book a mechanic to come to you, or shop the parts.', url: '/garage', tag: `reminder-${r._id}` });
  }
  return due.length;
};

const scheduleCarReminders = (logger = console) => {
  if (process.env.NODE_ENV === 'test') return null;
  const run = () => sendDue().catch((err) => logger.error(`Car reminders failed: ${err.message}`));
  setTimeout(run, 30_000);
  return setInterval(run, 30 * 60_000);
};

module.exports = { sendDue, scheduleCarReminders };
