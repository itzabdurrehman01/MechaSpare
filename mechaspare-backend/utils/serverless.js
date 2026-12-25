// utils/serverless.js
//
// Running on Vercel. There the server only runs while it is answering someone:
// timers stop in between, several copies can run at once, and connections are
// closed after five minutes. This file holds everything that makes up for that.
const mongoose = require('mongoose');
const { waitUntil } = require('@vercel/functions');

const enabled = () => !!process.env.VERCEL;

const AFTER_WRITE = 8_000; // time for notifications and emails that follow an answer
const SOCKET_LIFE = 280_000; // Vercel cuts connections at 300 seconds
const MINUTE = 60_000;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Every copy of the server has its own connections, a paused copy keeps the ones
// it has open, and the free database allows 500 in all. So: few of them, closed
// soon after use, and the indexes are checked by a job instead of at every start.
const DB_IDLE = 2_000;
const databaseOptions = { maxPoolSize: 4, maxConnecting: 1, maxIdleTimeMS: DB_IDLE, autoIndex: false, autoCreate: false };

/** Try something again a few times before giving up. */
const retry = async (fn, times = 6) => {
  for (let n = 1; ; n += 1) {
    try { return await fn(); } catch (err) {
      if (n >= times) throw err;
      await pause(300 * n);
    }
  }
};

const checkIndexes = async () => {
  for (const model of Object.values(mongoose.models)) await model.createIndexes();
};

// ---- Background jobs, run when someone uses the site ----
const JOBS = [
  { name: 'indexes', every: 24 * 60 * MINUTE, run: checkIndexes },
  { name: 'waiting-emails', every: 5 * MINUTE, run: () => require('../services/mailer').retryWaiting() },
  { name: 'booking-reminders', every: 5 * MINUTE, run: () => require('./scheduledJobs').remindUpcoming() },
  { name: 'unpaid-orders', every: 10 * MINUTE, run: () => require('./staleOrders').cancelStaleOnlineOrders() },
  { name: 'car-reminders', every: 30 * MINUTE, run: () => require('./carReminders').sendDue() },
  { name: 'stock-alerts', every: 10 * MINUTE, run: () => require('./stockAlerts').sendDue() },
  { name: 'backup-reminder', every: 360 * MINUTE, run: () => require('./backupReminder').remindAboutBackup() },
  { name: 'wider-search', every: 2 * MINUTE, run: () => require('./jobDispatch').widenWaiting() },
  { name: 'guarantees', every: 60 * MINUTE, run: () => require('./jobRules').escalateGuarantees() },
  { name: 'area-prices', every: 360 * MINUTE, run: () => require('../services/areaPrices').train() },
  { name: 'mechanic-roles', every: 360 * MINUTE, run: () => require('./mechanicRole').syncMechanicRoles() }
];

/** True for the one server that gets to run this job now. */
const claim = async ({ name, every }, now = new Date()) => {
  try {
    const res = await require('../models/JobRun').updateOne(
      { _id: name, ranAt: { $lte: new Date(now - every) } }, { $set: { ranAt: now } }, { upsert: true }
    );
    return !!(res.modifiedCount || res.upsertedCount);
  } catch (err) {
    if (err.code === 11000) return false; // not due yet, or another server took it
    throw err;
  }
};

/** Run every job that is due. Returns the names of those that ran. */
const runDueJobs = async (logger = console, now = new Date()) => {
  const ran = [];
  for (const job of JOBS) {
    try {
      if (!(await claim(job, now))) continue;
      await job.run();
      ran.push(job.name);
    } catch (err) {
      logger.error(`Job ${job.name} failed: ${err.message}`);
    }
  }
  return ran;
};

let nextCheck = 0;

/** Waits for the database, keeps the server up while an answer's follow-up work finishes, and runs due jobs. */
const middleware = (dbReady, logger) => (req, res, next) => {
  waitUntil(new Promise((resolve) => {
    res.on('close', async () => {
      const wrote = !['GET', 'HEAD', 'OPTIONS'].includes(req.method) || res.statusCode >= 500;
      const work = [pause(wrote ? AFTER_WRITE : DB_IDLE + 500)]; // at least until idle connections are closed
      if (Date.now() >= nextCheck && mongoose.connection.readyState === 1) {
        nextCheck = Date.now() + MINUTE;
        work.push(runDueJobs(logger).then((ran) => (ran.length ? pause(AFTER_WRITE) : pause(DB_IDLE + 500))));
      }
      await Promise.all(work);
      resolve();
    });
  }));
  dbReady.then(() => next(), next);
};

// ---- Live updates between copies of the server ----

/** Socket.IO settings: hold connections until the database is up, and replay what was missed during a reconnect. */
const socketOptions = (dbReady) => ({
  allowRequest: (req, done) => { dbReady.then(() => done(null, true), () => done('Database unavailable', false)); },
  connectionStateRecovery: { maxDisconnectionDuration: 2 * MINUTE, skipMiddlewares: false }
});

/** Pass live events between servers through the database. Needs a replica set (Atlas has one). */
const shareSockets = async (io) => {
  const { createAdapter } = require('@socket.io/mongo-adapter');
  const events = mongoose.connection.db.collection('socketEvents');
  await events.createIndex({ createdAt: 1 }, { expireAfterSeconds: 300 });
  io.adapter(createAdapter(events, { addCreatedAtField: true, heartbeatInterval: 15_000, heartbeatTimeout: 25_000, requestsTimeout: 2_000 }));
  // Close just before the host would, so the browser reconnects at once and gets what it missed.
  io.on('connection', (socket) => {
    const timer = setTimeout(() => socket.conn.close(), SOCKET_LIFE);
    timer.unref();
    socket.on('disconnect', () => clearTimeout(timer));
  });
};

module.exports = { enabled, databaseOptions, retry, middleware, socketOptions, shareSockets, runDueJobs };
