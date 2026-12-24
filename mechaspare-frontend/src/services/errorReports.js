// src/services/errorReports.js
// Tells the server when a page crashes, so it shows in the admin portal.
// Sends the message and the page only: never form contents or who was signed in.
import api from './apiService';

const seen = new Set();
// Noise from networks, extensions and old tabs after an update; nothing we can fix.
const IGNORE = /ResizeObserver|Script error|Network ?Error|Failed to fetch|Load failed|dynamically imported module|Importing a module script|AbortError|extension:\/\//i;

export const reportCrash = (error) => {
  const message = String(error?.message || error || '').slice(0, 1000);
  const stack = String(error?.stack || '').slice(0, 6000);
  if (process.env.NODE_ENV !== 'production' || !message || IGNORE.test(`${message} ${stack}`) || seen.has(message) || seen.size >= 5) return;
  seen.add(message);
  // Links can carry private codes (/reset-password?token=…, /share/<code>).
  const where = window.location.pathname.replace(/^\/share\/.*/, '/share/…');
  api.post('/errors', { message, where, stack }).catch(() => {});
};

export const watchForCrashes = () => {
  window.addEventListener('error', (e) => { if (e.error) reportCrash(e.error); });
  // Only real code faults; failed requests already show a message on the page.
  window.addEventListener('unhandledrejection', (e) => { if (e.reason instanceof TypeError || e.reason instanceof ReferenceError) reportCrash(e.reason); });
};
