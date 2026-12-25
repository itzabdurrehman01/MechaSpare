// utils/offers.js
//
// The rules around mechanics' offers: how long one counts, booking a mechanic, and
// taking back their other offers once they're busy or offline.

const ServiceRequest = require('../models/ServiceRequest');
const Mechanic = require('../models/Mechanic');
const Settings = require('../models/Settings');

const BOOKING_OFFER_LASTS_MS = 24 * 60 * 60 * 1000; // for a job on another day

/** Until when an offer made now counts. */
const offerEnds = async (job, from = Date.now()) => new Date(from + (job.isScheduled ? BOOKING_OFFER_LASTS_MS : (await Settings.current()).offerSeconds * 1000));
/** Until when a request sent now stays open; bookings for later stay open until their time. */
const requestEnds = async (job, from = Date.now()) => (job.isScheduled ? undefined : new Date(from + (await Settings.current()).requestMinutes * 60_000));

/** Is this offer still standing? */
const isLive = (bid, now = Date.now()) => bid?.status === 'pending' && !(bid.expiresAt && +bid.expiresAt <= now);
const secondsLeft = (bid, now = Date.now()) => (bid?.expiresAt ? Math.max(0, Math.round((+bid.expiresAt - now) / 1000)) : null);

/** A busy or offline mechanic can't come, so their open offers disappear for the customers too. */
const withdrawOffers = async (io, mechanicId, exceptJobId = null) => {
  const jobs = await ServiceRequest.find({
    status: 'pending', bids: { $elemMatch: { mechanic: mechanicId, status: 'pending' } }, ...(exceptJobId ? { _id: { $ne: exceptJobId } } : {})
  }).select('customer');
  for (const job of jobs) {
    await ServiceRequest.updateOne({ _id: job._id, status: 'pending', bids: { $elemMatch: { mechanic: mechanicId, status: 'pending' } } }, { $set: { 'bids.$.status': 'withdrawn' } });
    if (io) io.to(`user-${job.customer}`).emit('offer-withdrawn', { serviceRequestId: job._id, mechanicId });
  }
  return jobs.length;
};

/** The price or the request changed, so what was offered before no longer stands. Returns the job. */
const cancelOffers = (jobId, set = {}) => ServiceRequest.findOneAndUpdate(
  { _id: jobId, status: 'pending' }, { $set: { ...set, 'bids.$[open].status': 'withdrawn' } },
  { arrayFilters: [{ 'open.status': 'pending' }], returnDocument: 'after' }
);

const LOCK_MS = 10_000;

/**
 * Two customers can pick the same mechanic at the same moment. Only one at a time gets
 * past here, and `run` isn't called while the mechanic already has a job.
 */
const whileFree = async (mechanicId, jobId, run) => {
  const now = new Date();
  const mine = await Mechanic.updateOne({ _id: mechanicId, $or: [{ bookingLock: null }, { bookingLock: { $lt: new Date(now - LOCK_MS) } }] }, { $set: { bookingLock: now } });
  if (!mine.modifiedCount) return null;
  try {
    if (await require('./jobDispatch').hasActiveJob(mechanicId, jobId)) return null;
    return await run();
  } finally {
    await Mechanic.updateOne({ _id: mechanicId, bookingLock: now }, { $unset: { bookingLock: 1 } });
  }
};

/**
 * Give an open job to a mechanic at `price`. `only` are extra conditions the job must still
 * meet. Returns the job, or null when someone else was first.
 */
const book = (io, job, mechanicId, price, only = {}) => whileFree(mechanicId, job._id, async () => {
  const mine = job.bids.find((b) => String(b.mechanic) === String(mechanicId));
  const set = { status: 'accepted', acceptedAt: new Date(), mechanic: mechanicId, 'pricing.mechanicPrice': price, 'pricing.finalPrice': price };
  const taken = mine
    ? await ServiceRequest.findOneAndUpdate(
      { _id: job._id, status: 'pending', ...only },
      { $set: { ...set, 'bids.$[me].status': 'accepted', 'bids.$[me].price': price, 'bids.$[others].status': 'rejected' } },
      { arrayFilters: [{ 'me._id': mine._id }, { 'others._id': { $ne: mine._id } }], returnDocument: 'after' }
    )
    : await ServiceRequest.findOneAndUpdate(
      { _id: job._id, status: 'pending', ...only },
      { $set: { ...set, ...(job.bids.length ? { 'bids.$[].status': 'rejected' } : {}) } },
      { returnDocument: 'after' }
    );
  if (!taken) return null;
  if (!mine) await ServiceRequest.updateOne({ _id: job._id }, { $push: { bids: { mechanic: mechanicId, price, status: 'accepted', createdAt: new Date() } } });
  if (io) {
    const payload = { serviceRequestId: job._id, status: 'accepted', timestamp: new Date() };
    io.to(`user-${job.customer}`).to(`service-${job._id}`).emit('service-status-updated', payload);
    io.to(`mechanic-${mechanicId}`).emit('offer-accepted', { serviceRequestId: job._id, price });
    require('./jobDispatch').broadcastJob(io, taken, 'job-removed').catch(() => {});
  }
  await withdrawOffers(io, mechanicId, job._id);
  return taken;
});

module.exports = { offerEnds, requestEnds, cancelOffers, isLive, secondsLeft, withdrawOffers, book };
