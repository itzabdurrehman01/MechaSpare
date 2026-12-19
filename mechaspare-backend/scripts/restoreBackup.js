// scripts/restoreBackup.js
//
// Put a backup back into the database.
//
//   npm run restore -- --list                 show the backups you have
//   npm run restore -- --yes                  restore the newest backup
//   npm run restore -- <backup-name> --yes    restore a specific one
//
// Each collection in the backup replaces the collection of the same name.
// Collections that aren't in the backup are left alone. The current data is
// backed up first (reason "before-restore"), so a restore can itself be undone.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { createBackup, listBackups, readCollection, BACKUP_DIR } = require('../utils/backup');

const args = process.argv.slice(2);
const wanted = args.find((a) => !a.startsWith('--'));
const fmt = (b) => `${b.name}  (${b.documents} documents, ${b.reason}, ${new Date(b.createdAt).toLocaleString()})`;

(async () => {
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
    console.log(`Restored ${backup.name}`);
  } catch (err) {
    console.error('Restore failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
