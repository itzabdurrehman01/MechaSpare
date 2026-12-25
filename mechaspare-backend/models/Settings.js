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
  // Set prices (PKR). 0 takes the job off the list.
  priceJumpStart: { type: Number, default: 1200, min: 0 },
  priceTyreChange: { type: Number, default: 800, min: 0 },
  priceOilChange: { type: Number, default: 1500, min: 0 },
  priceCheckup: { type: Number, default: 1500, min: 0 },
  priceFitting: { type: Number, default: 1500, min: 0 },              // for each different part in an order
  // Used to suggest a price for a tow; the customer can offer more or less.
  towBase: { type: Number, default: 3000, min: 0 },
  towPerKm: { type: Number, default: 120, min: 0 },
  limitPrices: { type: Boolean, default: true },                      // refuse offers outside the area's price range
  cancelLimit: { type: Number, default: 3, min: 0 },                  // late cancellations in 30 days before a pause; 0 = no pauses
  guaranteeDays: { type: Number, default: 7, min: 0 },                // free repair if the problem comes back; 0 = none
  // How open requests work (utils/jobDispatch.js, utils/offers.js).
  offerSeconds: { type: Number, default: 30, min: 15 },               // how long one offer counts
  requestMinutes: { type: Number, default: 5, min: 2 },               // how long a request stays open
  ringSeconds: { type: Number, default: 30, min: 10 },                // wait without offers before asking further away
  // Suggested price = usual price here x night x demand x vehicle (services/suggestedPrice.js).
  nightPercent: { type: Number, default: 25, min: 0 },                // added from 10 pm to 6 am
  demandPercent: { type: Number, default: 50, min: 0 },               // the most added when mechanics are short
  vehicleMotorcycle: { type: Number, default: 60, min: 10 },          // percent of the price for a car
  vehicleRickshaw: { type: Number, default: 70, min: 10 },
  vehicleSuv: { type: Number, default: 120, min: 10 },
  vehicleVan: { type: Number, default: 120, min: 10 },
  vehicleTruck: { type: Number, default: 150, min: 10 },
  jobsOff: { type: [String], default: [] },                           // problems customers can't pick for now
  travelFee: { type: Number, default: 200, min: 0 },                  // customer cancels while the mechanic is on the way
  visitFee: { type: Number, default: 500, min: 0 },                   // cancels at the car, or refuses a needed extra cost
  walletMinimum: { type: Number, default: -1000 },                    // a mechanic whose balance is lower can't make offers
  selfieDays: { type: Number, default: 7, min: 0 },                   // days between identity selfies; 0 = only once
  returnDays: { type: Number, default: 7, min: 0 },                   // days to send parts back after delivery; 0 = no returns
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

const defaults = () => { const { _id, ...rest } = new Settings().toObject(); return rest; };

let cache = null;
let cachedAt = 0;
// On Vercel several copies of the server run at once and can't clear each other's
// cache, so there it's read every time: a changed price must show everywhere.
const CACHE_FOR = process.env.VERCEL ? 0 : 30_000;
// Several servers can ask for the first time at once; only one of them creates it.
const create = () => Settings.create({ key: 'platform' }).catch((err) => { if (err.code !== 11000) throw err; }).then(() => Settings.findOne({ key: 'platform' }).lean());

/** Current settings (cached for 30 s, except on Vercel). */
Settings.current = async () => {
  if (cache && Date.now() - cachedAt < CACHE_FOR) return cache;
  // Settings added since the document was saved get their default.
  cache = { ...defaults(), ...((await Settings.findOne({ key: 'platform' }).lean()) || (await create())) };
  cachedAt = Date.now();
  return cache;
};
Settings.clearCache = () => { cache = null; };

module.exports = Settings;
