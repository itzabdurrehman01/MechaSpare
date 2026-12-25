// services/mailer.js
// Sends account emails (address confirmation, password reset).
//   EMAIL_USER + EMAIL_PASS (SMTP)   Gmail (with an app password) or any mail server
//   BREVO_API_KEY + EMAIL_FROM       over HTTPS, for hosts that block email ports (Render's free plan)
// With both set, SMTP goes first and Brevo is the spare.
const nodemailer = require('nodemailer');
const { say, inLanguage, startRight } = require('../utils/messages');

const from = () => process.env.EMAIL_FROM || process.env.EMAIL_USER;
const hasSmtp = () => !!(process.env.EMAIL_USER && process.env.EMAIL_PASS);
const hasBrevo = () => !!(process.env.BREVO_API_KEY && from());
const isConfigured = () => hasSmtp() || hasBrevo();

const sendWithSmtp = async ({ to, subject, html }) => {
  const port = Number(process.env.EMAIL_PORT) || 587;
  const host = process.env.EMAIL_HOST || 'smtp.gmail.com';
  // Google shows app passwords with spaces, which aren't part of them.
  const pass = host === 'smtp.gmail.com' ? process.env.EMAIL_PASS.replace(/\s/g, '') : process.env.EMAIL_PASS;
  try {
    await nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      auth: { user: process.env.EMAIL_USER.trim(), pass }
    }).sendMail({ from: `"MechaSpare" <${from().trim()}>`, to, subject, html });
  } catch (err) {
    // A 5xx answer about the address means the email itself is wrong.
    const badAddress = err.code === 'EENVELOPE' && err.responseCode >= 500;
    throw Object.assign(new Error(`The mail server refused the email (${err.responseCode || err.code || 'no answer'}): ${String(err.message).slice(0, 200)}`), badAddress ? { status: 400 } : {});
  }
};

const sendWithBrevo = async ({ to, subject, html }) => {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: { name: 'MechaSpare', email: from() }, to: [{ email: to }], subject, htmlContent: html }),
    signal: AbortSignal.timeout(15_000)
  });
  if (!res.ok) throw Object.assign(new Error(`Brevo refused the email (${res.status}): ${(await res.text()).slice(0, 200)}`), { status: res.status });
};

const sendMail = async (mail) => {
  if (!hasSmtp()) return sendWithBrevo(mail);
  try {
    return await sendWithSmtp(mail);
  } catch (err) {
    if (err.status === 400 || !hasBrevo()) throw err;
    console.error(`${err.message}. Trying Brevo instead.`);
    return sendWithBrevo(mail).catch(() => { throw err; });
  }
};

// Names are typed by whoever signs up, so never put them in an email as HTML.
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const siteUrl = () => (process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0].trim().replace(/\/$/, '');

/**
 * The MechaSpare look for every email. All text is escaped here, so pass plain text.
 * Email apps ignore stylesheets, so the styles sit on each element.
 * Texts made with say() come out in `lang`.
 */
const template = ({ lang = 'en', heading, greeting, lines = [], code, button, footnote }) => {
  const e = (text) => escapeHtml(inLanguage(text, lang));
  const urdu = lang === 'ur';
  const font = `${urdu ? "'Noto Nastaliq Urdu','Jameel Noori Nastaleeq','Urdu Typesetting'," : ''}Segoe UI,Roboto,Helvetica,Arial,sans-serif`;
  const tall = (height) => (urdu ? 2.1 : height); // Urdu letters need more room between lines
  const link = button && (button.url || `${siteUrl()}${button.path || '/'}`);
  const p = `margin:0 0 16px;font-size:16px;line-height:${tall(1.6)};color:#3a424b;`;
  return `<!doctype html><html lang="${lang}" dir="${urdu ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#eff3f6;font-family:${font};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eff3f6;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" dir="${urdu ? 'rtl' : 'ltr'}" width="100%" cellpadding="0" cellspacing="0" style="font-family:${font};text-align:${urdu ? 'right' : 'left'};max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">
<tr><td dir="ltr" style="background:#1c2127;padding:22px 32px;font-size:20px;font-weight:800;color:#ffffff;">Mecha<span style="color:#f2b705;">Spare</span></td></tr>
<tr><td style="background:#f2b705;height:6px;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:32px;">
<h1 style="margin:0 0 16px;font-size:24px;line-height:${tall(1.25)};color:#15191e;">${e(heading)}</h1>
${greeting ? `<p style="${p}">${e(say('Hello {name},', { name: greeting }))}</p>` : ''}
${lines.filter(Boolean).map((l) => `<p style="${p}">${e(l)}</p>`).join('\n')}
${code ? `<p dir="ltr" style="margin:0 0 20px;padding:14px;border-radius:10px;background:#eff3f6;text-align:center;font-size:30px;font-weight:800;letter-spacing:8px;color:#15191e;">${e(code)}</p>` : ''}
${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="background:#f2b705;border-radius:10px;"><a href="${e(link)}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:700;color:#1c2127;text-decoration:none;">${e(button.label)}</a></td></tr></table>
<p style="margin:0 0 16px;font-size:13px;line-height:${tall(1.5)};color:#646c75;">${e(say('If the button doesn’t work, copy this address into your browser:'))}<br><a dir="ltr" href="${e(link)}" style="color:#1f5eff;word-break:break-all;">${e(link)}</a></p>` : ''}
${footnote ? `<p style="margin:0;padding-top:16px;border-top:1px solid #dbe1e6;font-size:13px;line-height:${tall(1.5)};color:#646c75;">${e(footnote)}</p>` : ''}
</td></tr></table>
<p dir="${urdu ? 'rtl' : 'ltr'}" style="margin:18px 0 0;font-size:12px;line-height:${tall(1.5)};color:#646c75;">${e(say('MechaSpare. Mechanics who come to you, and spare parts across Pakistan.'))}</p>
</td></tr></table></body></html>`;
};

/** Subject and body in one language: { subject, html }. `subject` falls back to the heading. */
const letter = (lang, { subject, ...rest }) => ({
  // Some email apps show the invisible direction marks in subjects as boxes.
  subject: startRight(inLanguage(subject || rest.heading, lang).replace(/[\u2066-\u2069]/g, '')),
  html: template({ lang, ...rest })
});

const HOUR = 3600_000;

/**
 * Send without failing the request. An email that can't go out is kept and tried
 * again until it expires (`validFor`, in ms), and the problem shows up in the admin portal.
 */
const sendQuietly = async ({ validFor = 48 * HOUR, ...mail }) => {
  if (!isConfigured()) return false;
  try {
    await sendMail(mail);
    return true;
  } catch (err) {
    console.error(`Email failed (${mail.subject}): ${err.message}`);
    await keepForLater(mail, err, validFor);
    await require('./errorAlerts').report({ source: 'email', message: `Emails are not going out: ${err.message}`, where: 'Email service' });
    return false;
  }
};

// 400 means the email itself is wrong (such as a bad address), so trying again won't help.
const keepForLater = async (mail, err, validFor) => {
  if (err.status === 400) return;
  try {
    await require('../models/EmailOutbox').create({ ...mail, lastError: err.message.slice(0, 300), expiresAt: new Date(Date.now() + validFor) });
  } catch (e) {
    console.error(`Could not keep an email for later: ${e.message}`);
  }
};

let retrying = null;
/** Try the waiting emails again, oldest first. Returns { sent, waiting }. */
const retryWaiting = () => {
  if (!retrying) retrying = retryAll().finally(() => { retrying = null; });
  return retrying;
};
const retryAll = async () => {
  const Outbox = require('../models/EmailOutbox');
  const live = () => ({ expiresAt: { $gt: new Date() } });
  let sent = 0;
  if (isConfigured()) {
    for (const mail of await Outbox.find(live()).sort({ createdAt: 1 }).limit(100).lean()) {
      try {
        await sendMail(mail);
        sent += 1;
        await Outbox.deleteOne({ _id: mail._id });
      } catch (err) {
        if (err.status === 400) { await Outbox.deleteOne({ _id: mail._id }); continue; }
        await Outbox.updateOne({ _id: mail._id }, { $set: { lastError: err.message.slice(0, 300) } });
        break; // the service is still refusing, so the rest would fail too
      }
    }
  }
  return { sent, waiting: await Outbox.countDocuments(live()) };
};

const scheduleRetries = (logger = console) => {
  if (process.env.NODE_ENV === 'test') return null;
  return setInterval(() => retryWaiting()
    .then(({ sent }) => { if (sent) logger.info(`Sent ${sent} email(s) that were waiting`); })
    .catch((err) => logger.error(`Sending waiting emails failed: ${err.message}`)), 5 * 60_000);
};

module.exports = { sendMail, sendQuietly, retryWaiting, scheduleRetries, template, letter, isConfigured, escapeHtml };
