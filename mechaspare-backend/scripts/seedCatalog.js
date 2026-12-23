// scripts/seedCatalog.js
//
// SAFE seed: adds the sample catalogue and demo accounts if they're missing
// and refreshes part details. It never deletes anything, so real accounts,
// jobs and orders are kept.   Run:  npm run seed

const mongoose = require('mongoose');
require('dotenv').config();

const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const SparePart = require('../models/SparePart');
const { buildSpareParts, sampleMechanics } = require('./catalog');

const DEMO_PASSWORD = 'password123';
// The demo logins are public knowledge, so they never go on a live server.
// There: `npm run seed` adds the parts only, `npm run create-admin` makes the admin.
const WITH_DEMO = process.env.NODE_ENV !== 'production';

const ensureUser = async (data) => {
  const existing = await User.findOne({ email: data.email });
  if (existing) {
    // Demo accounts have made-up numbers, so they count as confirmed.
    if (!existing.phoneVerified && data.email.endsWith('@example.com')) {
      await User.updateOne({ _id: existing._id }, { $set: { phoneVerified: true, phoneVerifiedAt: new Date() } });
    }
    return { user: existing, created: false };
  }
  const user = await new User({ ...data, password: DEMO_PASSWORD, isVerified: true, phoneVerified: true, phoneVerifiedAt: new Date() }).save();
  return { user, created: true };
};

// Demo customer, admin and mechanics
const seedDemoAccounts = async (report) => {
  const islamabad = { type: 'Point', coordinates: [33.6844, 73.0479], address: 'Blue Area, Islamabad', city: 'Islamabad', province: 'Federal' };
  for (const u of [
    { name: 'Demo Customer', email: 'user@example.com', phone: '+923001234567', role: 'customer', location: islamabad },
    { name: 'MechaSpare Admin', email: 'admin@example.com', phone: '+923001234569', role: 'admin', location: islamabad },
  ]) {
    if ((await ensureUser(u)).created) report.users++;
  }

  const zain = await ensureUser({ name: 'Zain Ahmed', email: 'mechanic@example.com', phone: '+923001234568', role: 'mechanic', location: { ...islamabad, coordinates: [33.6944, 73.0519], address: 'F-8, Islamabad' } });
  if (zain.created) report.users++;
  const mechanicSpecs = [
    { user: zain.user, licenseNumber: 'LIC123456', specialties: ['Engine', 'Brakes', 'Electrical'], minPrice: 1000, rating: { average: 4.8, count: 25 }, vehicle: { make: 'Honda', model: 'CD70', year: 2020, color: 'Red', plateNumber: 'ISB-1234' } },
  ];
  for (const m of sampleMechanics) {
    const r = await ensureUser({
      name: m.name, email: m.email, phone: m.phone, role: 'mechanic',
      location: { type: 'Point', coordinates: m.coords, address: m.address, city: m.address.split(', ').pop(), province: m.address.includes('Rawalpindi') ? 'Punjab' : 'Federal' },
    });
    if (r.created) report.users++;
    mechanicSpecs.push({ user: r.user, licenseNumber: `LIC${m.phone.slice(-6)}`, specialties: m.specialties, minPrice: m.minPrice, rating: m.rating, vehicle: { ...m.vehicle, year: 2019 } });
  }
  for (const spec of mechanicSpecs) {
    if (await Mechanic.exists({ user: spec.user._id })) continue;
    await new Mechanic({
      user: spec.user._id,
      licenseNumber: spec.licenseNumber,
      specialties: spec.specialties,
      experience: 5,
      hourlyRate: 1800,
      minPrice: spec.minPrice,
      maxDistance: 30,
      availability: { isAvailable: true, workingHours: { start: '08:00', end: '22:00' }, workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] },
      rating: spec.rating,
      vehicle: spec.vehicle,
      isVerified: true,
      verificationStatus: 'approved',
    }).save();
    report.mechanics++;
  }
};

const run = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27018/mechaspare';
  await mongoose.connect(uri);
  console.log(`Connected to ${uri.replace(/\/\/[^@]*@/, '//')}`);
  const report = { users: 0, mechanics: 0, partsAdded: 0, partsUpdated: 0 };

  if (WITH_DEMO) await seedDemoAccounts(report);

  // Parts: add missing ones; refresh descriptive details on existing ones
  // (price, stock and ratings are left as they are).
  for (const p of buildSpareParts()) {
    const existing = await SparePart.findOne({ partNumber: p.partNumber });
    if (!existing) {
      if (!WITH_DEMO) { delete p.rating; delete p.reviews; } // no invented ratings on a live shop
      await new SparePart(p).save();
      report.partsAdded++;
      continue;
    }
    const update = {
      name: p.name,
      description: p.description,
      category: p.category,
      brand: p.brand,
      company: p.company,
      specifications: p.specifications || existing.specifications,
      compatibility: p.compatibility || existing.compatibility,
      tags: p.tags || existing.tags,
    };
    if (p.warranty) update.warranty = p.warranty;
    const hasRealImage = (existing.images || []).some((i) => i.url && !i.url.includes('via.placeholder.com'));
    if (!hasRealImage && p.images?.length) update.images = p.images;
    await SparePart.updateOne({ _id: existing._id }, { $set: update });
    report.partsUpdated++;
  }

  console.log('Catalogue seeded (nothing deleted):');
  console.log(`  ${report.users} demo users added, ${report.mechanics} mechanic profiles added`);
  console.log(`  ${report.partsAdded} parts added, ${report.partsUpdated} parts refreshed`);
  if (!WITH_DEMO) { console.log('Production: no demo accounts. Create your admin with:  npm run create-admin -- you@example.com'); return; }
  console.log(`Demo logins use the password "${DEMO_PASSWORD}": user@example.com, mechanic@example.com (to mechanic4@), admin@example.com`);
};

run()
  .catch((e) => { console.error('Seed failed:', e.message); process.exitCode = 1; })
  .finally(() => mongoose.connection.close());
