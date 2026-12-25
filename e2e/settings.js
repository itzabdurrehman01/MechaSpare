// The browser tests run their own copy of MechaSpare, beside the one you use:
// other ports and another database, which is wiped at the start of every run.
const API_PORT = Number(process.env.E2E_API_PORT) || 5100;
const WEB_PORT = Number(process.env.E2E_WEB_PORT) || 3100;

module.exports = {
  MAILS: require('path').join(__dirname, '.site', `mails-${API_PORT}.jsonl`),
  API_PORT,
  WEB_PORT,
  API_URL: `http://localhost:${API_PORT}/api`,
  WEB_URL: `http://localhost:${WEB_PORT}`,
  MONGODB_URI: process.env.E2E_MONGODB_URI || 'mongodb://localhost:27018/mechaspare-e2e',
};
