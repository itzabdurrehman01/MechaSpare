const Mechanic = require('../models/Mechanic');

// Allowed status moves for a mechanic working a job.
const STATUS_TRANSITIONS = {
  assigned: ['on_the_way'],
  accepted: ['on_the_way'],
  on_the_way: ['arrived'],
  arrived: ['in_progress'],
  in_progress: ['completed']
};

// At the mechanic's workshop it's the customer who travels, so 'arrived' comes straight after booking.
const canTransition = (from, to, place) => (STATUS_TRANSITIONS[from] || []).includes(to) || (place === 'workshop' && ['assigned', 'accepted'].includes(from) && to === 'arrived');

const sameId = (a, b) => a != null && b != null && String(a._id || a) === String(b._id || b);

// Who may see / act on a service request.
// `mechanicId` is the caller's Mechanic profile id (null for non-mechanics).
const getServiceAccess = (user, service, mechanicId = null) => {
  const isAdmin = user.role === 'admin';
  const isCustomer = user.role === 'customer' && sameId(service.customer, user._id);
  const isAssignedMechanic = !!mechanicId && sameId(service.mechanic, mechanicId);
  const isBidder = !!mechanicId && (service.bids || []).some((b) => sameId(b.mechanic, mechanicId));
  return { isAdmin, isCustomer, isAssignedMechanic, isBidder };
};

const findMechanicIdForUser = async (user) => {
  if (user.role !== 'mechanic') return null;
  const mechanic = await Mechanic.findOne({ user: user._id }).select('_id');
  return mechanic ? mechanic._id : null;
};

// Apply a status change; on completion credit the mechanic exactly once.
// Returns an error message string, or null on success. Caller saves `service`.
const applyStatusChange = async (service, status, { finalPrice, notes, code } = {}) => {
  if (service.status === status) return null; // idempotent re-send
  if (!canTransition(service.status, status, service.place)) {
    return `Invalid status transition from ${service.status} to ${status}`;
  }

  const rules = require('./jobRules'); // here, so the models load first
  if (service.change?.at) return 'The customer changed this job. Look at the changes and agree to them first.';
  if (status === 'in_progress') {
    const wrong = await rules.checkStartCode(service._id, code);
    if (wrong) return wrong;
  }
  if (status === 'completed') {
    if (service.extras?.some((e) => e.status === 'pending')) return 'The customer hasn’t answered your extra cost yet. Wait for them, or take it back.';
    // The price only changes when the customer agrees to an extra cost.
    if (finalPrice != null && Number(finalPrice) !== Number(service.pricing.finalPrice)) return 'The price can’t be changed here. Send the extra cost to the customer first. If you can’t see how, update your MechaSpare app.';
  }

  service.status = status;
  if (notes) service.notes = notes;

  if (status === 'on_the_way') service.leftAt = new Date();

  if (status === 'arrived' && !service.actualArrival) {
    service.actualArrival = new Date();
  }

  if (status === 'completed') {
    service.completionTime = new Date();
    if (service.actualArrival) {
      service.duration = Math.round((service.completionTime - service.actualArrival) / 60000);
    }

    const wallet = require('./wallet');
    await wallet.addOldFees(service);
    const amount = Number(service.pricing.finalPrice) || 0;
    const earned = amount - wallet.feesIn(service);
    const until = await rules.guaranteeUntil(service);
    if (until) service.guarantee = { until };
    if (service.guaranteeOf) {
      await service.constructor.updateOne({ _id: service.guaranteeOf }, { $set: { 'guarantee.claim.status': 'done' } });
      if (!amount) service.payment = { method: 'cash', status: 'paid', amount: 0, paidAt: new Date() }; // nothing to pay
    }
    await Mechanic.updateOne(
      { _id: service.mechanic._id || service.mechanic },
      { $inc: { ...(service.guaranteeOf ? {} : { totalJobs: 1, completedJobs: 1 }), 'earnings.total': earned, 'earnings.pending': earned } }
    );
  }

  return null;
};

// Haversine distance in km. The app stores coordinates as [lat, lng].
/**
 * Database condition for "about this close, nearest first". Positions are stored
 * [lat, lng] but the database reads them as [lng, lat], so its distances are off
 * (always short enough once a third is added, in Pakistan). It only narrows the
 * list: always check the result with distanceKm.
 */
const roughlyNear = (coordinates, km) => ({ $near: { $geometry: { type: 'Point', coordinates }, $maxDistance: km * 1333 } });

const distanceKm = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b)) return Infinity;
  const [lat1, lng1] = a;
  const [lat2, lng2] = b;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

module.exports = {
  STATUS_TRANSITIONS,
  canTransition,
  sameId,
  getServiceAccess,
  findMechanicIdForUser,
  applyStatusChange,
  distanceKm,
  roughlyNear
};
