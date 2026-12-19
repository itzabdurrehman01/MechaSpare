// utils/backup.js
//
// Database backups without any external tools: every collection is written
// as gzipped Extended JSON (one document per line, types such as ObjectId and
// Date preserved), plus a manifest with the counts. Works the same on a laptop
// and on a server, and restores with scripts/restoreBackup.js.
//
//   backups/
//     mechaspare-2026-12-19T03-00-00Z-daily/
//       manifest.json
//       users.jsonl.gz
//       ...

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const mongoose = require('mongoose');

const { EJSON } = mongoose.mongo.BSON;

const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups'));
const BACKUP_KEEP = Math.max(1, Number(process.env.BACKUP_KEEP) || 14);
const DAY_MS = 24 * 60 * 60 * 1000;

// Folder names sort by time because the timestamp comes right after the db name.
const stamp = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, 'Z').replace(/:/g, '-');
const safeReason = (r) => String(r || 'manual').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 24) || 'manual';

const readManifest = (dir) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  } catch {
    return null;
  }
};

// Finished backups only (the manifest is written last), newest first.
const listBackups = () => {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.endsWith('.partial'))
    .map((e) => {
      const dir = path.join(BACKUP_DIR, e.name);
      const manifest = readManifest(dir);
      if (!manifest) return null;
      return {
        name: e.name,
        dir,
        createdAt: manifest.createdAt,
        reason: manifest.reason,
        database: manifest.database,
        documents: Object.values(manifest.collections || {}).reduce((n, c) => n + c, 0),
        collections: manifest.collections,
        bytes: manifest.bytes
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
};

const latestBackup = () => listBackups()[0] || null;

// Keep the newest BACKUP_KEEP backups of each kind (daily, manual, before-reset...).
const pruneBackups = () => {
  const byReason = {};
  listBackups().forEach((b) => { (byReason[b.reason] = byReason[b.reason] || []).push(b); });
  const removed = [];
  Object.values(byReason).forEach((list) => {
    list.slice(BACKUP_KEEP).forEach((b) => {
      fs.rmSync(b.dir, { recursive: true, force: true });
      removed.push(b.name);
    });
  });
  return removed;
};

let running = null;

/**
 * Write a full backup of the connected database.
 * @param {object} opts
 * @param {string} opts.reason  daily | startup | manual | before-reset | before-restore ...
 * @param {import('mongoose').Connection} [opts.connection]
 */
const createBackup = async ({ reason = 'manual', connection = mongoose.connection } = {}) => {
  // One at a time; a second caller gets the backup already running.
  if (running) return running;
  running = (async () => {
    if (connection.readyState !== 1) throw new Error('Database is not connected');
    const db = connection.db;
    const dbName = db.databaseName;
    const name = `${dbName}-${stamp()}-${safeReason(reason)}`;
    const dir = path.join(BACKUP_DIR, name);
    const tmp = `${dir}.partial`;
    fs.mkdirSync(tmp, { recursive: true });

    const collections = (await db.listCollections({}, { nameOnly: true }).toArray())
      .map((c) => c.name)
      .filter((n) => !n.startsWith('system.'))
      .sort();

    const counts = {};
    let bytes = 0;
    try {
      for (const coll of collections) {
        let count = 0;
        const cursor = db.collection(coll).find({}, { batchSize: 500 });
        const lines = Readable.from((async function* toLines() {
          for await (const doc of cursor) {
            count += 1;
            yield `${EJSON.stringify(doc, { relaxed: false })}\n`;
          }
        })());
        const file = path.join(tmp, `${coll}.jsonl.gz`);
        await pipeline(lines, zlib.createGzip(), fs.createWriteStream(file));
        counts[coll] = count;
        bytes += fs.statSync(file).size;
      }

      const manifest = {
        format: 'mechaspare-backup/1',
        database: dbName,
        reason: safeReason(reason),
        createdAt: new Date().toISOString(),
        collections: counts,
        bytes
      };
      fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(manifest, null, 2));
      fs.renameSync(tmp, dir);
    } catch (err) {
      fs.rmSync(tmp, { recursive: true, force: true });
      throw err;
    }

    pruneBackups();
    return { name, dir, collections: counts, bytes };
  })();

  try {
    return await running;
  } finally {
    running = null;
  }
};

// Read one collection file back into documents (used by the restore script).
const readCollection = async (file) => {
  const docs = [];
  const rl = readline.createInterface({
    input: fs.createReadStream(file).pipe(zlib.createGunzip()),
    crlfDelay: Infinity
  });
  for await (const line of rl) {
    if (line.trim()) docs.push(EJSON.parse(line, { relaxed: false }));
  }
  return docs;
};

/**
 * Daily backups while the server runs, plus one at startup when the newest
 * backup is more than a day old. Turn off with BACKUP_ENABLED=false.
 */
const scheduleBackups = (logger = console) => {
  if (process.env.BACKUP_ENABLED === 'false' || process.env.NODE_ENV === 'test') return null;

  const run = (reason) => createBackup({ reason })
    .then((b) => logger.info(`Database backup written: ${b.name} (${Object.values(b.collections).reduce((n, c) => n + c, 0)} documents)`))
    .catch((err) => logger.error(`Database backup failed: ${err.message}`));

  const startupCheck = () => {
    const last = latestBackup();
    if (!last || Date.now() - new Date(last.createdAt).getTime() > DAY_MS) run('startup');
  };
  if (mongoose.connection.readyState === 1) startupCheck();
  else mongoose.connection.once('connected', startupCheck);

  const { CronJob } = require('cron');
  return new CronJob(process.env.BACKUP_CRON || '0 3 * * *', () => run('daily'), null, true);
};

module.exports = {
  BACKUP_DIR,
  BACKUP_KEEP,
  createBackup,
  listBackups,
  latestBackup,
  pruneBackups,
  readCollection,
  scheduleBackups
};
