// services/mailer.js
// Sends account emails (address confirmation, password reset).
//   BREVO_API_KEY + EMAIL_FROM       over HTTPS; works on hosts that block email ports (Render's free plan)
//   EMAIL_USER + EMAIL_PASS (SMTP)   Gmail or any mail server
const nodemailer = require('nodemailer');

const from = () => process.env.EMAIL_FROM || process.env.EMAIL_USER;
const isConfigured = () => !!(process.env.BREVO_API_KEY ? from() : process.env.EMAIL_USER && process.env.EMAIL_PASS);

const sendMail = async ({ to, subject, html }) => {
  if (process.env.BREVO_API_KEY) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender: { name: 'MechaSpare', email: from() }, to: [{ email: to }], subject, htmlContent: html }),
      signal: AbortSignal.timeout(15_000)
    });
    if (!res.ok) throw new Error(`Brevo refused the email (${res.status}): ${(await res.text()).slice(0, 200)}`);
    return;
  }
  const port = Number(process.env.EMAIL_PORT) || 587;
  await nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
  }).sendMail({ from: `"MechaSpare" <${from()}>`, to, subject, html });
};

// Names are typed by whoever signs up, so never put them in an email as HTML.
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

module.exports = { sendMail, isConfigured, escapeHtml };
