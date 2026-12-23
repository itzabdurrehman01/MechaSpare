// instrument.js
// Error tracking with Sentry. Loaded first by server.js; does nothing unless
// SENTRY_DSN is set. SENTRY_TRACES_SAMPLE_RATE (0-1) turns on performance traces.
require('dotenv').config();

if (process.env.SENTRY_DSN) {
  const Sentry = require('@sentry/node');
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    release: process.env.APP_VERSION,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE || 0),
    // Never send passwords, tokens or codes.
    beforeSend(event) {
      const body = event.request?.data;
      if (body && typeof body === 'object') {
        ['password', 'currentPassword', 'newPassword', 'token', 'code', 'otp'].forEach((k) => { if (k in body) body[k] = '[removed]'; });
      }
      if (event.request?.headers) delete event.request.headers.authorization;
      return event;
    }
  });
}
