// scripts/backup.js
// Back up the database now:  npm run backup
// (The server also backs up daily on its own; see utils/backup.js.)

require('dotenv').config();
const mongoose = require('mongoose');
const { createBackup, listBackups, BACKUP_DIR } = require('../utils/backup');

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27018/mechaspare');
    const b = await createBackup({ reason: process.argv[2] || 'manual' });
    const docs = Object.values(b.collections).reduce((n, c) => n + c, 0);
    console.log(`Backup written: ${b.dir}`);
    console.log(`  ${docs} documents in ${Object.keys(b.collections).length} collections, ${(b.bytes / 1024).toFixed(1)} KB`);
    console.log(`  ${listBackups().length} backups kept in ${BACKUP_DIR}`);
    console.log(b.offsite ? '  Copied off-site.' : '  Not copied off-site (set BACKUP_S3_BUCKET to do that).');
  } catch (err) {
    console.error('Backup failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
