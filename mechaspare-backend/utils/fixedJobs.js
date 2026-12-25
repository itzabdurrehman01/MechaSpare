// utils/fixedJobs.js
// Common jobs with a set price (admins change the prices in Settings), and the
// suggested price for a tow.
const Settings = require('../models/Settings');
const { distanceKm } = require('./serviceLifecycle');

const FIXED_JOBS = {
  jump_start: { label: 'Battery jump start', setting: 'priceJumpStart', serviceType: 'emergency' },
  tyre_change: { label: 'Tyre change', setting: 'priceTyreChange', serviceType: 'emergency' },
  oil_change: { label: 'Oil change', setting: 'priceOilChange', serviceType: 'maintenance' },
  checkup: { label: 'Car check-up', setting: 'priceCheckup', serviceType: 'diagnostic' }
};

/** What the booking page shows: jobs with a price above zero. */
const priceList = async () => {
  const s = await Settings.current();
  return {
    fixedJobs: Object.entries(FIXED_JOBS).map(([id, j]) => ({ id, label: j.label, price: s[j.setting] })).filter((j) => j.price > 0),
    fittingPrice: s.priceFitting,
    tow: { base: s.towBase, perKm: s.towPerKm }
  };
};

/** Fitting every different part in an order. 0 = agree the price with a mechanic instead. */
const fittingPrice = async (differentParts) => (await Settings.current()).priceFitting * differentParts;

// Roads are longer than a straight line; about a third longer in cities.
const roadKm = (from, to) => Math.max(1, Math.round(distanceKm(from, to) * 1.3));

module.exports = { FIXED_JOBS, priceList, fittingPrice, roadKm };
