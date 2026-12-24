// utils/notifyAdmins.js
// Tell every admin something by push notification and email.
const User = require('../models/User');

const notifyAdmins = async ({ title, body, url, tag, subject = title, lines = [body], button, footnote }) => {
  const mailer = require('../services/mailer');
  const push = require('../services/pushService');
  const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('name email').limit(5).lean();
  await Promise.all(admins.map((a) => {
    push.toUser(a._id, { title, body, url, tag });
    return mailer.sendQuietly({
      to: a.email,
      subject,
      html: mailer.template({ heading: title, greeting: a.name, lines, button: { label: button, path: url }, footnote })
    });
  }));
  return admins.length;
};

module.exports = { notifyAdmins };
