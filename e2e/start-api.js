// Starts the API for the browser tests on a freshly wiped and seeded database.
// Playwright runs this from the e2e folder, so mechaspare-backend/.env (your real
// database, payment, SMS and email keys) is never loaded.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { API_PORT, WEB_URL, MONGODB_URI } = require('./settings');

const backend = path.join(__dirname, '..', 'mechaspare-backend');
const mongoose = require(path.join(backend, 'node_modules', 'mongoose'));

process.chdir(__dirname);
Object.assign(process.env, {
  NODE_ENV: 'development', // shows phone codes on screen and offers the test payment page
  PORT: String(API_PORT),
  MONGODB_URI,
  FRONTEND_URL: WEB_URL,
  JWT_SECRET: 'browser-tests-only-not-used-anywhere-else',
  BACKUP_ENABLED: 'false',
  BACKUP_DIR: path.join(__dirname, '.site', 'backups'), // never beside your real ones
});
// Without keys the API would generate some and save them in mechaspare-backend/.env.
const keys = require(path.join(backend, 'node_modules', 'web-push')).generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = keys.publicKey;
process.env.VAPID_PRIVATE_KEY = keys.privateKey;

// Emails go to a file the tests can read; nothing is really sent.
const { MAILS } = require('./settings');
fs.mkdirSync(path.dirname(MAILS), { recursive: true });
fs.writeFileSync(MAILS, '');
Object.assign(process.env, { BREVO_API_KEY: 'browser-tests-only', EMAIL_FROM: 'shop@example.com', EMAIL_USER: '', EMAIL_PASS: '' });
const realFetch = global.fetch;
global.fetch = async (url, options) => {
  if (!String(url).startsWith('https://api.brevo.com/')) return realFetch(url, options);
  const { to, subject, htmlContent } = JSON.parse(options.body);
  fs.appendFileSync(MAILS, `${JSON.stringify({ to: to[0].email, subject, html: htmlContent })}\n`);
  return new Response('{}', { status: 201 });
};

(async () => {
  const connection = await mongoose.createConnection(MONGODB_URI, { serverSelectionTimeoutMS: 5000 }).asPromise();
  // This wipes the database, so only ever one that is named as a browser-test one.
  if (!connection.name.endsWith('-e2e')) {
    throw new Error(`refusing to wipe "${connection.name}": the test database's name must end in -e2e`);
  }
  await connection.dropDatabase();
  await connection.close();
  execFileSync(process.execPath, [path.join(backend, 'scripts', 'seedCatalog.js')], { stdio: 'inherit' });
  require(path.join(backend, 'server.js'));
})().catch((err) => {
  console.error(`Browser tests could not start: ${err.message}`);
  if (err.name === 'MongooseServerSelectionError') console.error('Start the local database first: npm run db:up --prefix mechaspare-backend');
  process.exit(1);
});
