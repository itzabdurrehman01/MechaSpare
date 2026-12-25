// scripts/restoreBackup.js
//
// Put a backup back into the database.
//
//   npm run restore -- --list                 show the backups you have
//   npm run restore -- --yes                  restore the newest backup
//   npm run restore -- <backup-name> --yes    restore a specific one
//   npm run restore -- --list-offsite         backups copied to cloud storage
//   npm run restore -- <backup-name> --from-offsite --yes   download one, then restore it
//
// Each collection in the backup replaces the collection of the same name.
// Collections that aren't in the backup are left alone. The current data is
// backed up first (reason "before-restore"), so a restore can itself be undone.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { createBackup, listBackups, readCollection, BACKUP_DIR, listOffsite, downloadOffsite, offsiteEnabled } = require('../utils/backup');

const args = process.argv.slice(2);
const wanted = args.find((a) => !a.startsWith('--'));
const fmt = (b) => `${b.name}  (${b.documents} documents, ${b.reason}, ${new Date(b.createdAt).toLocaleString()})`;

// Photos and documents, from backups downloaded in the admin portal: files/<public|private>/<folder>/<name>.
const restoreFiles = async (root) => {
  if (!fs.existsSync(root)) return 0;
  const { putBack } = require('../services/storage');
  let count = 0;
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = path.join(entry.parentPath, entry.name);
    const key = path.relative(root, full).split(path.sep).join('/');
    if (!/^(public|private)\//.test(key)) continue;
    await putBack(key, fs.readFileSync(full));
    count += 1;
  }
  return count;
};

(async () => {
  if (args.includes('--list-offsite')) {
    if (!offsiteEnabled()) { console.log('Off-site backups are off (set BACKUP_S3_BUCKET).'); return; }
    (await listOffsite()).forEach((b) => console.log(b.name));
    return;
  }
  if (args.includes('--from-offsite') && wanted) {
    if (!offsiteEnabled()) { console.error('Off-site backups are off (set BACKUP_S3_BUCKET).'); process.exitCode = 1; return; }
    console.log(`Downloading ${wanted}…`);
    await downloadOffsite(wanted);
  }
  const backups = listBackups();
  if (args.includes('--list') || backups.length === 0) {
    if (backups.length === 0) console.log(`No backups found in ${BACKUP_DIR}`);
    backups.forEach((b) => console.log(fmt(b)));
    return;
  }

  const backup = wanted
    ? backups.find((b) => b.name === wanted || b.dir === path.resolve(wanted))
    : backups[0];
  if (!backup) {
    console.error(`No backup called "${wanted}". Run:  npm run restore -- --list`);
    process.exitCode = 1;
    return;
  }

  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27018/mechaspare';
  if (!args.includes('--yes')) {
    console.log(`This replaces these collections in ${uri.replace(/\/\/[^@]*@/, '//***@')}:`);
    Object.entries(backup.collections).forEach(([c, n]) => console.log(`  ${c}: ${n} documents`));
    console.log(`with the contents of ${fmt(backup)}.`);
    console.log('\nThe current data is backed up first. To go ahead, add --yes');
    return;
  }

  try {
    await mongoose.connect(uri);
    const safety = await createBackup({ reason: 'before-restore' });
    console.log(`Current data saved first: ${safety.name}`);

    const db = mongoose.connection.db;
    for (const coll of Object.keys(backup.collections)) {
      const file = path.join(backup.dir, `${coll}.jsonl.gz`);
      if (!fs.existsSync(file)) continue;
      const docs = await readCollection(file);
      await db.collection(coll).deleteMany({});
      if (docs.length) await db.collection(coll).insertMany(docs, { ordered: false });
      console.log(`  ${coll}: ${docs.length} restored`);
    }
    const photos = await restoreFiles(path.join(backup.dir, 'files'));
    if (photos) console.log(`  ${photos} uploaded photos and documents put back`);
    console.log(`Restored ${backup.name}`);
  } catch (err) {
    console.error('Restore failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
