// services/errorAlerts.js
// Keeps a list of problems for the admin portal and emails the admins about new
// ones. Never throws, and never stores request bodies, tokens or query strings.
const crypto = require('crypto');
const mongoose = require('mongoose');
const ErrorLog = require('../models/ErrorLog');

const REPEAT_AFTER = 24 * 3600_000; // the same problem is emailed at most once a day
const MAX_EMAILS_PER_DAY = 5;
let sent = []; // times of recent alert emails

// Links in messages can carry reset tokens, and addresses and numbers are personal.
const clean = (s, max) => String(s ?? '')
  .replace(/([?&#][^=\s&]+=)[^\s&"')]+/g, '$1…')
  .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, '[email]')
  .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[token]')
  .replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/g, '$1…@')
  .replace(/\+?\d{10,}/g, '[number]')
  .slice(0, max);

const fingerprintOf = (source, message, where) => crypto.createHash('sha256')
  .update(`${source}|${message.replace(/[0-9a-f]{24}|\d+/gi, '#')}|${where.replace(/[0-9a-f]{24}|\d+/gi, '#')}`).digest('hex').slice(0, 32);

const emailAdmins = async (entry) => {
  const mailer = require('./mailer');
  if (!mailer.isConfigured()) return;
  sent = sent.filter((t) => Date.now() - t < 24 * 3600_000);
  if (sent.length >= MAX_EMAILS_PER_DAY) return;
  sent.push(Date.now());
  const User = require('../models/User');
  const to = process.env.ALERT_EMAIL
    ? [process.env.ALERT_EMAIL]
    : (await User.find({ role: 'admin', isActive: { $ne: false } }).select('email').limit(5).lean()).map((u) => u.email);
  await Promise.all(to.map((email) => mailer.sendQuietly({
    to: email,
    subject: 'MechaSpare: something went wrong',
    html: mailer.template({
      heading: 'Something went wrong',
      lines: [
        entry.source === 'website' ? 'A page on the website stopped working for a visitor.' : 'The server ran into a problem.',
        entry.message,
        entry.where ? `Where: ${entry.where}` : null
      ],
      button: { label: 'Open the problem list', path: '/admin/errors' },
      footnote: 'You get at most one email a day about the same problem.'
    })
  })));
};

const report = async ({ source = 'server', message, where = '', stack = '' }) => {
  try {
    if (mongoose.connection.readyState !== 1) return;
    const msg = clean(message || 'Unknown error', 300);
    const place = clean(where, 200);
    const now = new Date();
    const entry = await ErrorLog.findOneAndUpdate(
      { fingerprint: fingerprintOf(source, msg, place) },
      { $set: { source, message: msg, where: place, stack: clean(stack, 3000), lastAt: now, resolved: false }, $inc: { count: 1 }, $setOnInsert: { firstAt: now } },
      { upsert: true, returnDocument: 'after' }
    );
    // An email problem can't be reported by email; it still shows in the portal.
    if (source === 'email') return;
    const claimed = await ErrorLog.findOneAndUpdate(
      { _id: entry._id, $or: [{ alertedAt: null }, { alertedAt: { $lt: new Date(now - REPEAT_AFTER) } }] },
      { $set: { alertedAt: now } }
    );
    if (claimed) await emailAdmins(entry);
  } catch (err) {
    console.error(`Could not record a problem: ${err.message}`);
  }
};

module.exports = { report, clean };
