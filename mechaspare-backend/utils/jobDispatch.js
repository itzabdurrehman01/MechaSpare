// utils/jobDispatch.js
//
// inDrive-style matching: a customer's request goes out to nearby online
// mechanics, each mechanic answers with a price (the customer's or their own),
// and the customer picks one offer.

const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceRequest = require('../models/ServiceRequest');
const { distanceKm } = require('./serviceLifecycle');

// Tow trucks are few, so a tow request goes out further.
const TOW_RADIUS_KM = 60;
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

// Mechanics (profile docs, user populated) who could take a job at `coords`.
const findNearbyMechanics = async (coords, radiusKm = DISPATCH_RADIUS_KM) => {
  const users = await User.find({
    role: 'mechanic',
    isActive: true,
    ...(await require('./jobRules').notPaused()),
    location: {
      $near: {
        $geometry: { type: 'Point', coordinates: coords },
        $maxDistance: radiusKm * 1000
      }
    }
  }).select('_id');

  if (users.length === 0) return [];

  return Mechanic.find({
    user: { $in: users.map((u) => u._id) },
    verificationStatus: 'approved',
    isActive: true,
    'availability.isAvailable': true
  }).populate('user', 'name avatar location');
};

const jobSummary = (job, mechanicCoords) => {
  const km = mechanicCoords ? distanceKm(mechanicCoords, job.location.coordinates) : null;
  return {
    _id: job._id,
    issue: job.issue,
    serviceType: job.serviceType,
    isEmergency: job.isEmergency,
    vehicle: `${job.vehicle.make} ${job.vehicle.model}${job.vehicle.year ? ` (${job.vehicle.year})` : ''}`,
    details: job.details,
    fixedJob: job.fixedJob,
    tow: job.tow?.km ? { address: job.tow.destination?.address || 'Pinned location', km: job.tow.km } : undefined,
    location: job.location.address || 'Pinned location',
    coordinates: job.location.coordinates,
    customerOffer: job.pricing.customerOffer,
    range: job.pricing.range?.max ? { min: job.pricing.range.min, fair: job.pricing.range.fair, max: job.pricing.range.max } : undefined,
    isScheduled: !!job.isScheduled,
    scheduleDate: job.isScheduled ? job.scheduleDate : undefined,
    images: job.images || [],
    offersCount: (job.bids || []).filter((b) => b.status !== 'rejected').length,
    distance: km == null ? null : roundKm(km),
    eta: km == null ? null : etaMinutes(km),
    createdAt: job.createdAt
  };
};

// Push a new or changed request to every nearby available mechanic.
const broadcastJob = async (io, job, event = 'new-job') => {
  if (!io) return 0;
  const mechanics = (await findNearbyMechanics(job.location.coordinates, job.serviceType === 'tow' ? TOW_RADIUS_KM : undefined)).filter((m) => canTake(m, job));
  mechanics.forEach((m) => {
    const summary = jobSummary(job, m.user?.location?.coordinates);
    io.to(`mechanic-${m._id}`).emit(event, summary);
    if (event === 'new-job') {
      // Required here, not at the top, to avoid a require cycle through the models.
      require('../services/pushService').toUser(m.user?._id, {
        title: `${job.serviceType === 'tow' ? 'Tow needed' : 'New request'}${summary.distance != null ? ` ${summary.distance} km away` : ' nearby'}`,
        body: `${summary.issue || 'Help needed'} · ${summary.vehicle} · ${job.fixedJob ? 'set price' : 'customer offers'} PKR ${Number(summary.customerOffer || 0).toLocaleString('en-US')}`,
        url: '/mechanic/jobs',
        tag: `new-job-${job._id}`
      });
    }
  });
  return mechanics.length;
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
  hasActiveJob
};
