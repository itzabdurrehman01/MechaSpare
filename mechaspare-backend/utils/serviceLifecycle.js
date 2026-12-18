const Mechanic = require('../models/Mechanic');

// Allowed status moves for a mechanic working a job.
const STATUS_TRANSITIONS = {
  assigned: ['on_the_way'],
  accepted: ['on_the_way'],
  on_the_way: ['arrived'],
  arrived: ['in_progress'],
  in_progress: ['completed']
};

const canTransition = (from, to) => (STATUS_TRANSITIONS[from] || []).includes(to);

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
const applyStatusChange = async (service, status, { finalPrice, notes } = {}) => {
  if (service.status === status) return null; // idempotent re-send
  if (!canTransition(service.status, status)) {
    return `Invalid status transition from ${service.status} to ${status}`;
  }

  service.status = status;
  if (notes) service.notes = notes;

  if (status === 'arrived' && !service.actualArrival) {
    service.actualArrival = new Date();
  }

  if (status === 'completed') {
    if (finalPrice !== undefined && finalPrice !== null) {
      service.pricing.finalPrice = finalPrice;
      service.pricing.mechanicPrice = finalPrice;
    }
    service.completionTime = new Date();
    if (service.actualArrival) {
      service.duration = Math.round((service.completionTime - service.actualArrival) / 60000);
    }

    const amount = Number(service.pricing.finalPrice) || 0;
    await Mechanic.updateOne(
      { _id: service.mechanic._id || service.mechanic },
      { $inc: { totalJobs: 1, completedJobs: 1, 'earnings.total': amount, 'earnings.pending': amount } }
    );
  }

  return null;
};

// Haversine distance in km. The app stores coordinates as [lat, lng].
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
  distanceKm
};
