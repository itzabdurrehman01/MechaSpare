// utils/backupReminder.js
// Reminds the admins once a week if nobody has downloaded a backup lately.
const Settings = require('../models/Settings');
const { notifyAdmins } = require('./notifyAdmins');

const WEEK = 7 * 24 * 3600_000;

const remindAboutBackup = async (now = new Date()) => {
  const weekAgo = new Date(now - WEEK);
  await Settings.current(); // makes sure the settings exist
  // A new shop gets a week before the first reminder.
  const claimed = await Settings.findOneAndUpdate({
    key: 'platform',
    createdAt: { $lt: weekAgo },
    $and: [
      { $or: [{ lastBackupDownloadAt: null }, { lastBackupDownloadAt: { $lt: weekAgo } }] },
      { $or: [{ backupReminderAt: null }, { backupReminderAt: { $lt: weekAgo } }] }
    ]
  }, { $set: { backupReminderAt: now } });
  if (!claimed) return 0;

  return notifyAdmins({
    title: 'Time to download a backup',
    body: 'Keep a fresh copy of your shop on your computer.',
    url: '/admin/settings',
    tag: 'backup',
    subject: 'Time to download a MechaSpare backup',
    lines: ['Nobody has downloaded a backup in the last week. If something ever happens to the server, a copy on your computer lets you bring everything back.'],
    button: 'Download a backup',
    footnote: 'This reminder comes at most once a week.'
  });
};

const scheduleBackupReminder = (logger = console) => {
  if (process.env.NODE_ENV === 'test') return null;
  const run = () => remindAboutBackup().catch((err) => logger.error(`Backup reminder failed: ${err.message}`));
  setTimeout(run, 60_000);
  return setInterval(run, 6 * 3600_000);
};

module.exports = { remindAboutBackup, scheduleBackupReminder };
