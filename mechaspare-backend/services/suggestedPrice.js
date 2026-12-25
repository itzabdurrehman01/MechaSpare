// services/suggestedPrice.js
//
// The price we suggest for a job: the usual price in this area (services/areaPrices.js)
// x the night x how short mechanics are right now x the type of vehicle.
const ServiceRequest = require('../models/ServiceRequest');
const Settings = require('../models/Settings');
const areaPrices = require('./areaPrices');
const { distanceKm, roughlyNear } = require('../utils/serviceLifecycle');
const { findNearbyMechanics, stillOpen } = require('../utils/jobDispatch');

const LOWEST = 0.7;     // of the suggested price; less than this isn't accepted
const NEARBY_KM = 10;   // counts as "in your area"
const PERCENT = { motorcycle: 'vehicleMotorcycle', rickshaw: 'vehicleRickshaw', suv: 'vehicleSuv', van: 'vehicleVan', truck: 'vehicleTruck' };
const NOON = new Date('2026-01-01T07:00:00Z'); // the night is added here, not by what was learned

const round50 = (n) => Math.round(n / 50) * 50;

/** Free mechanics and other people's open requests around a place. */
const around = async (at, customer) => {
  const [free, requests] = await Promise.all([
    findNearbyMechanics(at, NEARBY_KM, { free: true }),
    ServiceRequest.find({ status: 'pending', isScheduled: { $ne: true }, ...(customer ? { customer: { $ne: customer } } : {}), location: roughlyNear(at, NEARBY_KM), ...stillOpen() }).select('location.coordinates').limit(200).lean()
  ]);
  return { mechanics: free.length, requests: requests.filter((r) => distanceKm(r.location.coordinates, at) <= NEARBY_KM).length };
};

/**
 * { min, fair, max, seen, factor, why } or null when the job has no usual price.
 * `fair` is the suggested price. `why` lists what makes it higher than usual.
 */
const suggest = async ({ job, at, when, km, vehicle = 'car', customer }) => {
  const usual = await areaPrices.estimate({ job, at, when: NOON, km });
  if (!usual) return null;
  const settings = await Settings.current();
  const night = areaPrices.isNight(when || Date.now()) ? 1 + settings.nightPercent / 100 : 1;
  let demand = 1;
  if (!when && settings.demandPercent > 0) {
    const { mechanics, requests } = await around(at.map(Number), customer);
    demand = Math.min(1 + settings.demandPercent / 100, Math.max(1, requests / Math.max(1, mechanics)));
  }
  const size = (settings[PERCENT[vehicle]] ?? 100) / 100;
  const factor = night * demand * size;
  const lowest = settings.minCustomerOffer;
  const fair = Math.max(lowest, round50(usual.fair * factor));
  const min = Math.min(fair, Math.max(lowest, round50(usual.min * factor), Math.ceil((fair * LOWEST) / 50) * 50));
  const max = Math.max(fair, Math.min(round50(usual.max * factor), fair * 2));
  return { min, fair, max, seen: usual.seen, factor: Math.round(factor * 1000) / 1000, why: [night > 1 && 'night', demand > 1 && 'demand', size > 1 && 'vehicle'].filter(Boolean) };
};

module.exports = { suggest, around, NEARBY_KM };
