// scripts/prepareHosted.js
// Runs before the server on hosts without a command line (Render's free plan).
// Fills an empty shop with the parts catalogue and makes the first admin from
// ADMIN_EMAIL and ADMIN_PASSWORD. Does nothing once those exist.
require('dotenv').config();
const path = require('path');
const { execFileSync } = require('child_process');
const mongoose = require('mongoose');
const User = require('../models/User');
const SparePart = require('../models/SparePart');
const Settings = require('../models/Settings');
const { CATALOG_2, buildSpareParts } = require('./catalog');

(async () => {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20_000 });
  // An address without a database name silently uses one called "test".
  if (mongoose.connection.name === 'test') throw new Error('MONGODB_URI has no database name. Put /mechaspare before the "?", e.g. ...mongodb.net/mechaspare?retryWrites=true');

  if (!(await SparePart.exists({}))) {
    execFileSync(process.execPath, [path.join(__dirname, 'seedCatalog.js')], { stdio: 'inherit' });
  }

  // Give the shop newer catalogue parts once. They arrive sold out, so nobody can
  // order something you don't have, and parts you hid later don't come back.
  const settings = await Settings.current();
  if ((settings.catalogVersion || 1) < 2) {
    let added = 0;
    for (const p of buildSpareParts().filter((x) => CATALOG_2.includes(x.partNumber))) {
      if (await SparePart.exists({ partNumber: p.partNumber })) continue;
      await new SparePart({ ...p, stock: 0, rating: undefined }).save();
      added += 1;
    }
    await Settings.updateOne({ key: 'platform' }, { $set: { catalogVersion: 2 } });
    if (added) console.log(`${added} new parts added, sold out until you enter their stock in the admin portal.`);
  }

  // Lost the phone and the backup codes: set RESET_TWO_FACTOR to the admin's email, restart, then remove it.
  const reset = (process.env.RESET_TWO_FACTOR || '').trim().toLowerCase();
  if (reset) {
    const done = await require('../services/twoFactorAuthService').disable({ email: reset, role: 'admin' });
    console.log(done.matchedCount ? 'Two-step sign-in turned off. Remove RESET_TWO_FACTOR now.' : 'RESET_TWO_FACTOR: no admin has that email.');
  }

  if (!(await User.exists({ role: 'admin' }))) {
    const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || '';
    if (!email || !password) console.warn('No admin yet: set ADMIN_EMAIL and ADMIN_PASSWORD, then restart.');
    else if (password.length < 10) console.warn('No admin made: ADMIN_PASSWORD needs at least 10 characters.');
    // Never promote: someone else could have signed up with this address first.
    else if (await User.exists({ email })) console.warn('No admin made: an ordinary account already uses ADMIN_EMAIL. Use another address.');
    else {
      await new User({ name: 'MechaSpare Admin', email, password, phone: '+923000000000', role: 'admin', isVerified: true }).save();
      console.log('Admin account created from ADMIN_EMAIL.');
    }
  }
  await mongoose.disconnect();
})().catch((err) => {
  console.error(`Could not prepare the database: ${err.message}`);
  process.exit(1);
});
