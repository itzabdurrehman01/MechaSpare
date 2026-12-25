// utils/jobDispatch.js
//
// inDrive-style matching: a customer's request goes out to nearby online
// mechanics, each mechanic answers with a price (the customer's or their own),
// and the customer picks one offer.

const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceRequest = require('../models/ServiceRequest');
const { distanceKm, roughlyNear } = require('./serviceLifecycle');
const { say, sayIssue } = require('./messages');
const { isLive, secondsLeft } = require('./offers');

// Tow trucks are few, so a tow request goes out further.
const TOW_RADIUS_KM = 60;
// Asked next, one after the other, when nobody closer answers.
const WIDER_KM = [50, 100];
const WIDEN_AFTER_MS = 2 * 60 * 1000;
const WIDEN_BOOKING_AFTER_MS = 30 * 60 * 1000; // booked for later, so there's time
const DISPATCH_RADIUS_KM = Number(process.env.DISPATCH_RADIUS_KM) || 25;
const REQUEST_TTL_MS = 2 * 60 * 60 * 1000; // open requests older than this stop showing to mechanics
const ACTIVE_STATUSES = ['assigned', 'accepted', 'on_the_way', 'arrived', 'in_progress'];

// Rough city driving time: 25 km/h average plus a couple of minutes to set off.
const etaMinutes = (km) => Math.max(3, Math.round((km / 25) * 60) + 2);

const roundKm = (km) => Math.round(km * 10) / 10;

/** Tows go to people with a tow truck, and someone who only tows isn't sent repairs. */
const canTake = (mechanic, job) => {
  const skills = mechanic.specialties || [];
  if (job.serviceType === 'tow') return skills.includes('Towing');
  return !(skills.length === 1 && skills[0] === 'Towing');
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const minutes = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };

/** Is this one of the mechanic's working hours? Always yes for those who haven't set any. */
const worksAt = (mechanic, when = new Date()) => {
  const { useHours, workingHours, workingDays } = mechanic.availability || {};
  if (!useHours) return true;
  const pk = new Date(new Date(when).getTime() + 5 * 3600_000); // Pakistan time, read with the UTC methods
  const now = pk.getUTCHours() * 60 + pk.getUTCMinutes();
  const start = minutes(workingHours?.start || '08:00');
  const end = minutes(workingHours?.end || '20:00');
  const on = (day) => !workingDays?.length || workingDays.includes(DAYS[(day + 7) % 7]);
  const today = pk.getUTCDay();
  if (start === end) return on(today);
  if (start < end) return on(today) && now >= start && now < end;
  return (now >= start && on(today)) || (now < end && on(today - 1)); // past midnight still belongs to the day before
};

const startRadius = (job) => (job.serviceType === 'tow' ? TOW_RADIUS_KM : DISPATCH_RADIUS_KM);
const radiusOf = (job) => Math.max(job.searchKm || 0, startRadius(job));
const nextRadius = (job) => WIDER_KM.find((km) => km > radiusOf(job)) || null;

// Mechanics (profile docs, user populated) who could take a job at `coords`.
const findNearbyMechanics = async (coords, radiusKm = DISPATCH_RADIUS_KM) => {
  const users = await User.find({
    role: 'mechanic',
    isActive: true,
    ...(await require('./jobRules').notPaused()),
    location: roughlyNear(coords, radiusKm)
  }).select('location');

  const close = users.filter((u) => distanceKm(u.location.coordinates, coords) <= radiusKm);
  if (close.length === 0) return [];

  return Mechanic.find({
    user: { $in: close.map((u) => u._id) },
    verificationStatus: 'approved',
    isActive: true,
    'availability.isAvailable': true
  }).populate('user', 'name avatar location');
};

const jobSummary = (job, mechanicCoords, customer) => {
  const km = mechanicCoords ? distanceKm(mechanicCoords, job.location.coordinates) : null;
  return {
    _id: job._id,
    issue: job.issue,
    serviceType: job.serviceType,
    isEmergency: job.isEmergency,
    vehicle: `${job.vehicle.make} ${job.vehicle.model}${job.vehicle.year ? ` (${job.vehicle.year})` : ''}`,
    details: job.details,
    fixedJob: job.fixedJob,
    autoAccept: !!job.autoAccept,
    tow: job.tow?.km ? { address: job.tow.destination?.address || 'Pinned location', km: job.tow.km } : undefined,
    location: job.location.address || 'Pinned location',
    coordinates: job.location.coordinates,
    customerOffer: job.pricing.customerOffer,
    range: job.pricing.range?.max ? { min: job.pricing.range.min, fair: job.pricing.range.fair, max: job.pricing.range.max } : undefined,
    isScheduled: !!job.isScheduled,
    scheduleDate: job.isScheduled ? job.scheduleDate : undefined,
    images: job.images || [],
    offersCount: (job.bids || []).filter((b) => isLive(b)).length,
    distance: km == null ? null : roundKm(km),
    eta: km == null ? null : etaMinutes(km),
    createdAt: job.createdAt,
    searchKm: job.searchKm,
    customer // { finished, warning }: see customerRecords in utils/jobRules.js
  };
};

/**
 * Push a new or changed request to nearby available mechanics. New ones only reach
 * people in their working hours; `beyondKm` skips those already asked.
 */
const broadcastJob = async (io, job, event = 'new-job', { beyondKm = 0 } = {}) => {
  const isNew = event === 'new-job';
  const skipped = new Set(((await ServiceRequest.findById(job._id).select('skippedBy').lean())?.skippedBy || []).map(String));
  const mechanics = (await findNearbyMechanics(job.location.coordinates, radiusOf(job))).filter((m) => canTake(m, job)
    && (!isNew || worksAt(m, job.isScheduled ? job.scheduleDate : undefined))
    && !skipped.has(String(m._id))
    && !(beyondKm && distanceKm(m.user.location.coordinates, job.location.coordinates) <= beyondKm));
  const customer = isNew && mechanics.length ? (await require('./jobRules').customerRecords([job.customer]))[String(job.customer._id || job.customer)] : undefined;
  mechanics.forEach((m) => {
    const summary = jobSummary(job, m.user?.location?.coordinates, customer);
    if (io) io.to(`mechanic-${m._id}`).emit(event, summary);
    if (isNew) {
      // Required here, not at the top, to avoid a require cycle through the models.
      require('../services/pushService').toUser(m.user?._id, {
        title: say(job.serviceType === 'tow'
          ? (summary.distance != null ? 'Tow needed {km} km away' : 'Tow needed nearby')
          : (summary.distance != null ? 'New request {km} km away' : 'New request nearby'), { km: summary.distance }),
        body: say(job.fixedJob ? '{issue}, {vehicle}. Set price {price}.' : '{issue}, {vehicle}. The customer offers {price}.', {
          issue: sayIssue(summary.issue, 'Help needed'), vehicle: summary.vehicle, price: `PKR ${Number(summary.customerOffer || 0).toLocaleString('en-US')}`
        }),
        url: '/mechanic/jobs',
        tag: `new-job-${job._id}`
      });
    }
  });
  return mechanics.length;
};

/** Ask mechanics further away, stepping out until someone is reached. Returns { notified, searchKm }. */
const widenSearch = async (io, job) => {
  let now = job;
  let notified = 0;
  for (let km = nextRadius(now); km && !notified; km = nextRadius(now)) {
    const beyondKm = radiusOf(now);
    // Only one of several checks at once gets to do this step.
    const mine = await ServiceRequest.findOneAndUpdate(
      { _id: now._id, status: 'pending', searchKm: now.searchKm ?? null }, { $set: { searchKm: km, searchWidenedAt: new Date() } }, { returnDocument: 'after' }
    );
    if (!mine) break;
    now = mine;
    notified = await broadcastJob(io, now, 'new-job', { beyondKm });
  }
  return { notified, searchKm: now.searchKm };
};

/** Has an open request waited long enough without an offer to ask further away? */
const shouldWiden = (job, now = Date.now()) => job.status === 'pending' && !job.mechanic && !!nextRadius(job)
  && !job.bids.some((b) => isLive(b))
  && now - Math.max(+job.createdAt, +(job.searchWidenedAt || 0)) > (job.isScheduled ? WIDEN_BOOKING_AFTER_MS : WIDEN_AFTER_MS)
  && (job.isScheduled ? job.scheduleDate > now : now - job.createdAt < REQUEST_TTL_MS);

/** Nobody took it in time (or the booked time has passed), and mechanics no longer see it. */
const isOver = (job, now = Date.now()) => job.status === 'pending' && !job.mechanic
  && (job.isScheduled ? +job.scheduleDate < now : now - job.createdAt > REQUEST_TTL_MS);

/** Close such a request and tell the customer. True if this call closed it. */
const closeOver = async (io, job) => {
  const done = await ServiceRequest.updateOne(
    { _id: job._id, status: 'pending' },
    { $set: { status: 'cancelled', cancellation: { by: 'system', at: new Date(), late: false }, cancellationReason: 'No mechanic took it in time' } }
  );
  if (!done.modifiedCount) return false;
  const customer = job.customer._id || job.customer;
  if (io) {
    io.to(`user-${customer}`).emit('service-status-updated', { serviceRequestId: job._id, status: 'cancelled', timestamp: new Date() });
    notifyBidders(io, job, 'job-removed', { reason: 'expired' });
  }
  require('../services/pushService').toUser(customer, {
    title: say('No mechanic took your request'),
    body: say('Your request has ended. You can send it again, maybe with a higher price.'),
    url: '/request-service',
    tag: `offers-${job._id}`
  });
  return true;
};

/** For customers who closed the page while waiting. */
const widenWaiting = async (io = null, now = Date.now()) => {
  const over = await ServiceRequest.find({
    status: 'pending', mechanic: null,
    $or: [{ isScheduled: { $ne: true }, createdAt: { $lt: new Date(now - REQUEST_TTL_MS) } }, { isScheduled: true, scheduleDate: { $lt: new Date(now) } }]
  }).limit(100);
  for (const job of over) await closeOver(io, job);
  const jobs = await ServiceRequest.find({
    status: 'pending', mechanic: null, createdAt: { $lt: new Date(now - WIDEN_AFTER_MS) },
    $or: [{ createdAt: { $gt: new Date(now - REQUEST_TTL_MS) } }, { isScheduled: true, scheduleDate: { $gt: new Date(now) } }]
  }).sort({ createdAt: 1 }).limit(100);
  let widened = 0;
  for (const job of jobs) if (shouldWiden(job, now)) { await widenSearch(io, job); widened += 1; }
  return widened;
};

// Tell every mechanic who offered on a job that it is gone (taken or cancelled).
const notifyBidders = (io, job, event, payload = {}, exceptMechanicId = null) => {
  if (!io) return;
  (job.bids || []).forEach((b) => {
    const id = String(b.mechanic?._id || b.mechanic);
    if (exceptMechanicId && id === String(exceptMechanicId)) return;
    io.to(`mechanic-${id}`).emit(event, { serviceRequestId: job._id, ...payload });
  });
};

// Offer as the customer sees it.
const formatOffer = (bid, job) => {
  const mech = bid.mechanic || {};
  const coords = mech.user?.location?.coordinates;
  const km = Array.isArray(coords) ? distanceKm(coords, job.location.coordinates) : null;
  return {
    _id: bid._id,
    status: bid.status,
    price: bid.price,
    secondsLeft: secondsLeft(bid),
    counter: bid.counter || null,
    isCustomerPrice: bid.price === job.pricing.customerOffer,
    createdAt: bid.createdAt,
    mechanic: {
      _id: mech._id,
      name: mech.user?.name || 'Mechanic',
      avatar: mech.user?.avatar,
      rating: Math.round((mech.rating?.average || 0) * 10) / 10,
      ratingCount: mech.rating?.count || 0,
      completedJobs: mech.completedJobs || 0,
      experience: mech.experience || 0,
      specialties: mech.specialties || [],
      vehicle: mech.vehicle ? [mech.vehicle.make, mech.vehicle.model, mech.vehicle.color].filter(Boolean).join(' ') : '',
      coordinates: coords || null
    },
    distance: km == null ? null : roundKm(km),
    eta: km == null ? null : etaMinutes(km)
  };
};

/** Marks one of several offers as the best mix of price, wait and rating, and says what it wins on. */
const markBest = (offers) => {
  if (offers.length < 2) return offers;
  // A few ratings count for little, so one lucky 5 doesn't beat a hundred 4.8s.
  const stars = ({ mechanic: m }) => (m.rating * m.ratingCount + 4 * 3) / (m.ratingCount + 3);
  const low = Math.min(...offers.map((o) => o.price));
  const quick = Math.min(...offers.map((o) => o.eta ?? Infinity));
  const top = Math.max(...offers.map(stars));
  // 12 minutes more waiting weighs as much as a 10% higher price, or two thirds of a star.
  const cost = (o) => o.price / low - 1 + (o.eta == null ? 0.5 : (o.eta - quick) / 120) + (5 - stars(o)) * 0.15;
  const best = offers.reduce((a, b) => (cost(b) < cost(a) || (cost(b) === cost(a) && b.price < a.price) ? b : a));
  const wins = [best.price === low && 'price', best.eta === quick && 'time', best.mechanic.ratingCount > 0 && stars(best) === top && 'rating'].filter(Boolean);
  return offers.map((o) => (o === best ? { ...o, best: true, bestFor: wins } : o));
};

const hasActiveJob = (mechanicId, exceptJobId) => ServiceRequest.exists({
  mechanic: mechanicId,
  status: { $in: ACTIVE_STATUSES },
  ...(exceptJobId ? { _id: { $ne: exceptJobId } } : {})
});

module.exports = {
  DISPATCH_RADIUS_KM,
  REQUEST_TTL_MS,
  ACTIVE_STATUSES,
  etaMinutes,
  canTake,
  findNearbyMechanics,
  jobSummary,
  broadcastJob,
  notifyBidders,
  formatOffer,
  markBest,
  hasActiveJob,
  worksAt,
  widenSearch,
  shouldWiden,
  widenWaiting,
  isOver,
  closeOver,
  radiusOf
};
