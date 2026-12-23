// services/smsService.js
//
// Sends text messages. Pick a provider with SMS_PROVIDER:
//   console (default in development) - prints the message in the server log
//   twilio  - TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM (or TWILIO_MESSAGING_SERVICE_SID)
//   http    - any SMS gateway with an HTTP API (most Pakistani providers):
//             SMS_HTTP_URL with {to} and {message} placeholders, e.g.
//             https://api.example.pk/send?key=XXX&to={to}&msg={message}
//             SMS_HTTP_METHOD=GET|POST (POST sends JSON {to, message, from: SMS_FROM})
//
// In production with no provider set, sending fails with a clear error.

let log = console;
const setLogger = (logger) => { log = logger || console; };

const provider = () => (process.env.SMS_PROVIDER
  || (process.env.NODE_ENV === 'production' ? 'none' : 'console')).toLowerCase();

const isConfigured = () => provider() !== 'none';

// 03001234567 / 3001234567 / +923001234567 -> +923001234567
const toE164 = (phone) => {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  if (digits.startsWith('+92')) return digits;
  if (digits.startsWith('92') && digits.length === 12) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `+92${digits.slice(1)}`;
  if (digits.length === 10) return `+92${digits}`;
  return digits.startsWith('+') ? digits : `+${digits}`;
};

const sendTwilio = async (to, message) => {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) throw new Error('Twilio is not configured');
  const body = new URLSearchParams({ To: to, Body: message });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) body.set('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID);
  else body.set('From', process.env.TWILIO_FROM || '');
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`SMS failed (${res.status}): ${data.message || 'Twilio error'}`);
  }
};

const sendHttp = async (to, message) => {
  const url = process.env.SMS_HTTP_URL;
  if (!url) throw new Error('SMS_HTTP_URL is not set');
  const method = (process.env.SMS_HTTP_METHOD || 'GET').toUpperCase();
  // Many local gateways want the number without the plus.
  const number = process.env.SMS_HTTP_NUMBER_FORMAT === 'local' ? `0${to.slice(3)}` : to.replace(/^\+/, '');
  const filled = url.replace('{to}', encodeURIComponent(number)).replace('{message}', encodeURIComponent(message));
  const res = method === 'POST'
    ? await fetch(filled, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: number, message, from: process.env.SMS_FROM }) })
    : await fetch(filled);
  if (!res.ok) throw new Error(`SMS failed (${res.status})`);
};

/** Send a text. Throws if it couldn't be sent. */
const sendSms = async (phone, message) => {
  const to = toE164(phone);
  switch (provider()) {
    case 'console':
      log.info(`[SMS to ${to}] ${message}`);
      return { to, provider: 'console' };
    case 'twilio':
      await sendTwilio(to, message);
      return { to, provider: 'twilio' };
    case 'http':
      await sendHttp(to, message);
      return { to, provider: 'http' };
    default:
      throw new Error('Text messages are not set up on this server (SMS_PROVIDER).');
  }
};

module.exports = { sendSms, toE164, isConfigured, provider, setLogger };
