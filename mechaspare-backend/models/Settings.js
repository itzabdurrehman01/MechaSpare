// models/Settings.js
// Platform settings admins can change without a code change. One document.
const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  key: { type: String, default: 'platform', unique: true },
  commissionPercent: { type: Number, default: 0, min: 0, max: 50 },   // MechaSpare's fee on mechanic jobs
  shippingFee: { type: Number, default: 500, min: 0, max: 10000 },    // parts delivery (PKR)
  freeShippingOver: { type: Number, default: 0, min: 0 },             // 0 = never free
  referralReward: { type: Number, default: 300, min: 0, max: 5000 },  // credit for each side (PKR)
  minCustomerOffer: { type: Number, default: 300, min: 0 },           // lowest price a customer can offer
  lastBackupDownloadAt: Date,
  backupReminderAt: Date,
  // Shown across the site; empty ones are hidden.
  supportPhone: { type: String, default: '' },
  supportWhatsapp: { type: String, default: '' },
  supportEmail: { type: String, default: '' },
  supportHours: { type: String, default: '' },
  // Where customers can send a transfer for parts. None = the option is hidden.
  transferAccounts: [{ _id: false, method: String, title: String, number: String }],
  catalogVersion: { type: Number, default: 1 },                       // which sample parts this shop has been given
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const Settings = mongoose.model('Settings', settingsSchema);

let cache = null;
let cachedAt = 0;
// On Vercel several copies of the server run at once and can't clear each other's
// cache, so there it's read every time: a changed price must show everywhere.
const CACHE_FOR = process.env.VERCEL ? 0 : 30_000;
/** Current settings (cached for 30 s, except on Vercel). */
Settings.current = async () => {
  if (cache && Date.now() - cachedAt < CACHE_FOR) return cache;
  cache = (await Settings.findOne({ key: 'platform' }).lean()) || (await Settings.create({ key: 'platform' })).toObject();
  cachedAt = Date.now();
  return cache;
};
Settings.clearCache = () => { cache = null; };

module.exports = Settings;
