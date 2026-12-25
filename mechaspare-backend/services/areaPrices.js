// services/areaPrices.js
//
// The lowest, fair and highest price for a job in an area. Collects real prices,
// trains utils/priceModel.js on them and keeps the result in the database.
const ServiceRequest = require('../models/ServiceRequest');
const PriceModel = require('../models/PriceModel');
const KnownPrice = require('../models/KnownPrice');
const Settings = require('../models/Settings');
const engine = require('../utils/priceModel');
const online = require('../utils/onlinePrices');
const { roadKm } = require('../utils/fixedJobs');

// Jobs people bargain over. `spread`: how much the price differs from car to car
// in the same area; repairs vary more than roadside help. "Something else" can be
// anything, so it has no range.
const JOBS = {
  battery: { label: 'Battery / jump start', start: (s) => s.priceJumpStart || 2000, spread: 0.22 },
  tyre: { label: 'Flat tyre', start: (s) => s.priceTyreChange || 1500, spread: 0.22 },
  nostart: { label: "Car won't start", start: () => 2000, spread: 0.32 },
  overheat: { label: 'Overheating', start: () => 3000, spread: 0.4 },
  engine: { label: 'Engine check', start: () => 2000, spread: 0.3 },
  brakes: { label: 'Brakes', start: () => 2500, spread: 0.4 },
  electrical: { label: 'Electrical', start: () => 2000, spread: 0.4 },
  fuel: { label: 'Out of fuel', start: () => 2000, spread: 0.22 },
  tow: { label: 'Towing', start: (s, km) => s.towBase + s.towPerKm * km, spread: 0.22 }
};

const { extrasTotal } = require('../utils/jobRules');

const DAY = 86400_000;
const HALF_LIFE = 120 * DAY; // a price this old counts half
const OLDEST = 540 * DAY;
// One person can't set an area's prices alone: all their jobs of one kind there
// count as at most this many. Two people agreeing on fake jobs share a customer.
const PERSON_LIMIT = { m: 2, c: 0.6 }; // mechanic, customer
const CACHE_FOR = 5 * 60_000;

const isNight = (date) => { const h = (new Date(date).getUTCHours() + 5) % 24; return h >= 22 || h < 6; }; // Pakistan time

/** Which job a request is for. Older apps only send the words. */
const jobOf = (r) => {
  if (r.fixedJob || r.fitOrder) return null;
  if (JOBS[r.problem]) return r.problem;
  if (r.problem) return null;
  if (r.serviceType === 'tow') return 'tow';
  const text = String(r.issue || '').toLowerCase();
  return Object.keys(JOBS).find((id) => text.startsWith(`${JOBS[id].label.toLowerCase()}:`) || text.startsWith(`${JOBS[id].label.toLowerCase()} - `)) || null;
};

/** Road distance of a tow: the map's own figure when it's believable, else worked out from the straight line. */
const towKm = (from, to, claimed) => {
  const own = roadKm(from, to);
  const said = Number(claimed);
  return said >= own * 0.6 && said <= own * 2.2 + 2 ? Math.max(1, Math.round(said)) : own;
};

const okPlace = (c) => Array.isArray(c) && c.length === 2 && c.every((n) => Number.isFinite(Number(n)));

// ---- Learning ----

const collect = async (now) => {
  const settings = await Settings.current();
  const since = new Date(now - OLDEST);
  const [requests, known] = await Promise.all([
    ServiceRequest.find({ createdAt: { $gte: since }, fixedJob: null, fitOrder: null, $or: [{ status: 'completed' }, { 'bids.0': { $exists: true } }] })
      .sort({ createdAt: -1 }).limit(5000)
      .select('customer mechanic status problem serviceType issue location.coordinates pricing.finalPrice extras bids.mechanic bids.price scheduleDate createdAt tow.km payment.status pricing.factor visitOnly').lean(),
    KnownPrice.find({ createdAt: { $gte: since } }).sort({ createdAt: -1 }).limit(2000).lean()
  ]);
  const samples = [];
  const count = { jobs: 0, offers: 0, known: 0, online: 0 };
  const add = (kind, weight, job, price, at, date, km, people, when) => {
    if (!okPlace(at) || !(price > 0)) return;
    const start = JOBS[job].start(settings, km || 10) * online.cityLevel(at);
    const y = Math.log(price / start);
    if (Math.abs(y) > Math.log(6)) return; // a typing mistake, or not really this job
    samples.push({ job, at: at.map(Number), y, spread: JOBS[job].spread, night: when ? isNight(when) : false, weight: weight * 0.5 ** (Math.max(0, now - new Date(date)) / HALF_LIFE), people, real: kind !== 'online' });
    count[kind] += 1;
  };
  for (const r of requests) {
    const job = jobOf(r);
    if (!job || (job === 'tow' && !r.tow?.km)) continue;
    const at = r.location?.coordinates;
    const when = r.scheduleDate || r.createdAt;
    const done = r.status === 'completed' && r.payment?.status !== 'refunded' && !r.visitOnly;
    // Learn the usual price: without what the night, the demand and the vehicle added. The night is then already out of it.
    const factor = r.pricing?.factor || 1;
    const learnAt = r.pricing?.factor ? null : when;
    if (done) add('jobs', 1, job, ((r.pricing?.finalPrice || 0) - extrasTotal(r)) / factor, at, r.createdAt, r.tow?.km, [`m${r.mechanic}`, `c${r.customer}`], learnAt);
    // Offers that weren't taken say what mechanics ask for, which is a weaker sign.
    for (const b of r.bids || []) {
      if (done && String(b.mechanic) === String(r.mechanic)) continue;
      add('offers', 0.2, job, b.price / factor, at, r.createdAt, r.tow?.km, [`m${b.mechanic}`, `c${r.customer}`], learnAt);
    }
  }
  for (const p of online.list()) add('online', p.weight, p.job, p.price, p.at, online.COLLECTED, p.km, []);
  for (const k of known) add('known', 2, k.job, k.price, k.coordinates, k.createdAt, k.km, []);

  // Many prices from the same person for one job in one area count as a few.
  const cell = (s, person) => `${person}|${s.job}|${Math.round(s.at[0] * 20)}|${Math.round(s.at[1] * 20)}`;
  const totals = new Map();
  samples.forEach((s) => s.people.forEach((p) => totals.set(cell(s, p), (totals.get(cell(s, p)) || 0) + s.weight)));
  samples.forEach((s) => { s.weight *= Math.min(1, ...s.people.map((p) => PERSON_LIMIT[p[0]] / totals.get(cell(s, p)))); });
  return { samples, count };
};

let cache = null;
let cachedAt = 0;

/** Learn again from every price so far. */
const train = async (now = Date.now()) => {
  const { samples, count } = await collect(now);
  const model = engine.train(samples);
  const saved = { points: model.points, params: model.params, learnedFrom: count, accuracy: engine.accuracy(model), trainedAt: new Date(now) };
  await PriceModel.replaceOne({ _id: 'current' }, saved, { upsert: true });
  cache = { ...model, ...saved };
  cachedAt = Date.now();
  return cache;
};

const current = async () => {
  if (cache && Date.now() - cachedAt < CACHE_FOR) return cache;
  const doc = await PriceModel.findById('current').lean();
  // Unchanged since last time: no need to work it out again.
  if (!doc) return train(); // the first time
  if (!(cache && +cache.trainedAt === +doc.trainedAt)) {
    cache = { ...engine.build(doc?.points || [], doc?.params), learnedFrom: doc?.learnedFrom || { jobs: 0, offers: 0, known: 0, online: 0 }, accuracy: doc?.accuracy || null, trainedAt: doc?.trainedAt || null };
  }
  cachedAt = Date.now();
  return cache;
};
const clearCache = () => { cache = null; };

const scheduleTraining = (logger = console) => {
  if (process.env.NODE_ENV === 'test') return;
  const run = () => train().catch((err) => logger.error(`Learning prices failed: ${err.message}`));
  setTimeout(run, 30_000).unref();
  setInterval(run, 6 * 3600_000).unref();
};

// ---- Answering ----

/**
 * { min, fair, max, seen } for a job at [lat, lng], or null when it has no range.
 * `seen` is how many real prices for this job came from within 5 km.
 */
const estimate = async ({ job, at, when = Date.now(), km }) => {
  if (!JOBS[job] || !okPlace(at) || (job === 'tow' && !(km > 0))) return null;
  const [model, settings] = await Promise.all([current(), Settings.current()]);
  const x = { job, at: at.map(Number), night: isNight(when), spread: JOBS[job].spread };
  const start = JOBS[job].start(settings, km) * online.cityLevel(x.at);
  if (!(start > 0)) return null;
  const p = engine.predict(model, x, start);
  const min = Math.max(p.min, settings.minCustomerOffer);
  const fair = Math.max(p.fair, min);
  return { min, fair, max: Math.max(p.max, fair), seen: engine.seenNear(model, x) };
};

const pkr = (n) => `PKR ${Number(n).toLocaleString('en-US')}`;
/** Why a price isn't allowed, or null. Requests without a range allow any price. */
const outside = (range, price) => {
  if (!range?.max) return null;
  if (price < range.min) return `The lowest price for this job here is ${pkr(range.min)}`;
  if (price > range.max) return `The highest price for this job here is ${pkr(range.max)}`;
  return null;
};

module.exports = { JOBS, isNight, jobOf, towKm, train, current, clearCache, scheduleTraining, estimate, outside };
