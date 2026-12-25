// routes/jobRules.js
// Extra costs during a job, free repairs under the guarantee, and paused accounts.
const express = require('express');
const { body, param } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const ServiceRequest = require('../models/ServiceRequest');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const push = require('../services/pushService');
const storage = require('../services/storage');
const rules = require('../utils/jobRules');
const { hasActiveJob } = require('../utils/jobDispatch');
const { distanceKm } = require('../utils/serviceLifecycle');

const router = express.Router();
const pkr = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;
const id = param('id').isMongoId();
const AT_THE_CAR = ['arrived', 'in_progress'];

const myMechanic = (req) => Mechanic.findOne({ user: req.user._id });
const tellBoth = (req, job) => {
  const io = req.app.get('io');
  if (io) io.to(`user-${job.customer}`).to(`mechanic-${job.mechanic}`).to(`service-${job._id}`).emit('service-status-updated', { serviceRequestId: job._id, status: job.status, timestamp: new Date() });
};

// ---- Extra costs: found during the job, paid only if the customer says yes ----
const EXTRAS_MAX = 10;

// @route   POST /api/job-rules/jobs/:id/extras  { label, amount, photo }   mechanic
router.post('/jobs/:id/extras', verifyToken, authorize('mechanic'), [
  id,
  body('label').isString().trim().isLength({ min: 3, max: 100 }).withMessage('Say what the extra cost is for'),
  body('amount').isInt({ min: 50, max: 500000 }).withMessage('The cost must be between PKR 50 and 500,000'),
  body('photo').custom((v, { req }) => typeof v === 'string' && storage.isOurPublicUrl(v, 'jobs', req.user._id)).withMessage('Add a photo so the customer can see why')
], validate, asyncHandler(async (req, res) => {
  const mechanic = await myMechanic(req);
  const mine = { _id: req.params.id, mechanic: mechanic?._id };
  const job = await ServiceRequest.findOneAndUpdate(
    { ...mine, status: { $in: AT_THE_CAR }, 'payment.status': { $ne: 'paid' }, [`extras.${EXTRAS_MAX - 1}`]: { $exists: false }, 'extras.status': { $ne: 'pending' } },
    { $push: { extras: { label: req.body.label, amount: Number(req.body.amount), photo: req.body.photo } } }, { returnDocument: 'after' }
  );
  if (!job) {
    const found = mechanic && await ServiceRequest.findOne(mine);
    if (!found) return res.status(404).json({ message: 'Job not found' });
    if (found.extras.some((e) => e.status === 'pending')) return res.status(409).json({ message: 'Wait for the customer to answer your last extra cost first' });
    if (found.extras.length >= EXTRAS_MAX) return res.status(400).json({ message: `A job can have up to ${EXTRAS_MAX} extra costs` });
    return res.status(400).json({ message: 'Extra costs can be added while you’re at the car' });
  }
  tellBoth(req, job);
  push.toUser(job.customer, {
    title: `Extra cost: ${pkr(req.body.amount)}`, body: `${(req.user.name || 'Your mechanic').split(' ')[0]} asks for this: ${req.body.label}. Open MechaSpare to say yes or no.`,
    url: `/track/${job._id}`, tag: `extra-${job._id}`
  });
  return res.status(201).json({ extras: job.extras });
}));

// @route   DELETE /api/job-rules/jobs/:id/extras/:extraId   mechanic takes back one that isn't answered
router.delete('/jobs/:id/extras/:extraId', verifyToken, authorize('mechanic'), [id, param('extraId').isMongoId()], validate, asyncHandler(async (req, res) => {
  const mechanic = await myMechanic(req);
  const before = mechanic && await ServiceRequest.findOneAndUpdate(
    { _id: req.params.id, mechanic: mechanic._id, extras: { $elemMatch: { _id: req.params.extraId, status: 'pending' } } },
    { $pull: { extras: { _id: req.params.extraId, status: 'pending' } } }
  );
  if (!before) return res.status(409).json({ message: 'The customer has already answered' });
  storage.removeUrl(before.extras.id(req.params.extraId).photo);
  tellBoth(req, before);
  return res.json({ message: 'Taken back' });
}));

// @route   POST /api/job-rules/jobs/:id/extras/:extraId/answer  { approve }   customer
router.post('/jobs/:id/extras/:extraId/answer', verifyToken, authorize('customer'), [id, param('extraId').isMongoId(), body('approve').isBoolean({ strict: true })], validate, asyncHandler(async (req, res) => {
  const { approve } = req.body;
  const mine = { _id: req.params.id, customer: req.user._id };
  const asked = await ServiceRequest.findOne({ ...mine, extras: { $elemMatch: { _id: req.params.extraId, status: 'pending' } } });
  const extra = asked?.extras.id(req.params.extraId);
  // One step, so two taps can't add the cost twice.
  const job = extra && await ServiceRequest.findOneAndUpdate(
    { ...mine, status: { $in: AT_THE_CAR }, 'payment.status': { $ne: 'paid' }, extras: { $elemMatch: { _id: extra._id, status: 'pending' } } },
    { $set: { 'extras.$.status': approve ? 'approved' : 'declined', 'extras.$.answeredAt': new Date() }, ...(approve ? { $inc: { 'pricing.finalPrice': extra.amount } } : {}) },
    { returnDocument: 'after' }
  );
  if (!job) return res.status(409).json({ message: 'This extra cost is no longer waiting for an answer' });
  tellBoth(req, job);
  push.toMechanic(job.mechanic, {
    title: approve ? `Approved: ${pkr(extra.amount)}` : 'The customer said no', body: approve ? `${extra.label}. The new total is ${pkr(job.pricing.finalPrice)}.` : `Don’t do this work: ${extra.label}. The price stays ${pkr(job.pricing.finalPrice)}.`,
    url: `/mechanic/job/${job._id}`, tag: `extra-${job._id}`
  });
  return res.json({ extras: job.extras, finalPrice: job.pricing.finalPrice });
}));

// ---- Repair guarantee ----
const GUARANTEE_KM = 50;

// @route   POST /api/job-rules/jobs/:id/guarantee  { details, location? }   customer: the same problem is back
router.post('/jobs/:id/guarantee', verifyToken, authorize('customer'), [
  id,
  body('details').isString().trim().isLength({ min: 10, max: 400 }).withMessage('Tell us what is wrong (at least 10 characters)'),
  body('location').optional().isObject(),
  body('location.coordinates').if(body('location').exists()).isArray({ min: 2, max: 2 }),
  body('location.coordinates.0').if(body('location').exists()).isFloat({ min: -90, max: 90 }),
  body('location.coordinates.1').if(body('location').exists()).isFloat({ min: -180, max: 180 }),
  body('location.address').optional().isString().trim().isLength({ max: 200 })
], validate, asyncHandler(async (req, res) => {
  const job = await ServiceRequest.findOne({ _id: req.params.id, customer: req.user._id, status: 'completed' });
  if (!job) return res.status(404).json({ message: 'Finished job not found' });
  if (!(job.guarantee?.until > new Date())) return res.status(400).json({ message: 'The repair guarantee for this job has ended. You can still report a problem.' });
  if (job.payment?.status !== 'paid') return res.status(400).json({ message: 'Pay for the job first, then ask for a free repair' });
  const at = req.body.location ? req.body.location.coordinates.map(Number) : job.location.coordinates;
  if (distanceKm(at, job.location.coordinates) > GUARANTEE_KM) return res.status(400).json({ message: `The guarantee covers visits within ${GUARANTEE_KM} km of where the job was done. Report a problem instead and we’ll help.` });

  const mechanic = await Mechanic.findOne({ _id: job.mechanic, verificationStatus: 'approved', isActive: true });
  const claim = { status: mechanic ? 'open' : 'with_admin', details: req.body.details, askedAt: new Date(), location: { coordinates: at, address: req.body.location ? req.body.location.address : job.location.address } };
  const saved = await ServiceRequest.findOneAndUpdate({ _id: job._id, 'guarantee.claim.status': null }, { $set: { 'guarantee.claim': claim } }, { returnDocument: 'after' });
  if (!saved) return res.status(400).json({ message: 'You already asked for a free repair of this job' });
  if (!mechanic) await rules.toAdmin(saved, 'The mechanic no longer works with MechaSpare.');
  else {
    push.toMechanic(mechanic._id, { title: 'Free repair needed', body: `A problem you fixed is back: ${job.issue}. Answer within 48 hours.`, url: '/mechanic/jobs', tag: `guarantee-${job._id}` });
  }
  tellBoth(req, saved);
  return res.status(201).json({ guarantee: saved.guarantee });
}));

// @route   GET /api/job-rules/guarantees   mechanic: free repairs waiting for an answer
router.get('/guarantees', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await myMechanic(req);
  const jobs = mechanic ? await ServiceRequest.find({ mechanic: mechanic._id, 'guarantee.claim.status': 'open' })
    .select('issue vehicle guarantee completionTime customer').populate('customer', 'name').sort({ 'guarantee.claim.askedAt': 1 }).lean() : [];
  res.json({ guarantees: jobs });
}));

// @route   POST /api/job-rules/guarantees/:id/start   mechanic goes there now
router.post('/guarantees/:id/start', verifyToken, authorize('mechanic'), [id], validate, asyncHandler(async (req, res) => {
  const mechanic = await myMechanic(req);
  if (!mechanic) return res.status(404).json({ message: 'Mechanic profile not found' });
  if (await hasActiveJob(mechanic._id)) return res.status(409).json({ message: 'Finish your current job first' });
  const first = await ServiceRequest.findOneAndUpdate(
    { _id: req.params.id, mechanic: mechanic._id, 'guarantee.claim.status': 'open' }, { $set: { 'guarantee.claim.status': 'visiting' } }, { returnDocument: 'after' }
  );
  if (!first) return res.status(404).json({ message: 'This free repair is no longer waiting for you' });
  const { claim } = first.guarantee;
  let visit;
  try {
    visit = await ServiceRequest.create({
      customer: first.customer, mechanic: mechanic._id, status: 'accepted', serviceType: first.serviceType, vehicle: first.vehicle,
      issue: `Free repair: ${first.issue}`.slice(0, 500), details: claim.details,
      location: { type: 'Point', coordinates: claim.location.coordinates, address: claim.location.address, city: first.location.city, province: first.location.province },
      pricing: { customerOffer: 0, mechanicPrice: 0, finalPrice: 0 }, guaranteeOf: first._id
    });
  } catch (err) {
    await ServiceRequest.updateOne({ _id: first._id }, { $set: { 'guarantee.claim.status': 'open' } });
    throw err;
  }
  await ServiceRequest.updateOne({ _id: first._id }, { $set: { 'guarantee.claim.visit': visit._id } });
  tellBoth(req, first);
  push.toUser(first.customer, { title: 'Your free repair is booked', body: `${(req.user.name || 'Your mechanic').split(' ')[0]} is getting ready to come back.`, url: `/track/${visit._id}`, tag: `guarantee-${first._id}` });
  return res.status(201).json({ job: visit });
}));

// @route   POST /api/job-rules/guarantees/:id/decline  { reason }   mechanic can't or won't: an admin decides
router.post('/guarantees/:id/decline', verifyToken, authorize('mechanic'), [id, body('reason').isString().trim().isLength({ min: 5, max: 300 }).withMessage('Say why you can’t do it')], validate, asyncHandler(async (req, res) => {
  const mechanic = await myMechanic(req);
  const job = mechanic && await ServiceRequest.findOneAndUpdate(
    { _id: req.params.id, mechanic: mechanic._id, 'guarantee.claim.status': 'open' }, { $set: { 'guarantee.claim.status': 'with_admin' } }, { returnDocument: 'after' }
  );
  if (!job) return res.status(404).json({ message: 'This free repair is no longer waiting for you' });
  await rules.toAdmin(job, `The mechanic said no: ${req.body.reason}.`);
  tellBoth(req, job);
  return res.json({ message: 'Our team will decide what happens next' });
}));

// ---- Paused accounts ----
// @route   GET /api/job-rules/pause   customer or mechanic: am I paused?
router.get('/pause', verifyToken, asyncHandler(async (req, res) => {
  const until = await rules.pausedUntil(req.user._id);
  res.json({ until, message: until ? rules.pauseMessage(until, req.user.role) : '' });
}));

// @route   GET /api/job-rules/pauses   admin
router.get('/pauses', verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const users = await User.find({ 'bookingPause.until': { $gt: new Date() } }).select('name phone role bookingPause').sort({ 'bookingPause.until': 1 }).limit(200).lean();
  res.json({ paused: users.map((u) => ({ _id: u._id, name: u.name, phone: u.phone, role: u.role, until: u.bookingPause.until })) });
}));

// @route   DELETE /api/job-rules/pauses/:id   admin: end the pause and start counting again
router.delete('/pauses/:id', verifyToken, authorize('admin'), [id], validate, asyncHandler(async (req, res) => {
  const user = await User.findOneAndUpdate({ _id: req.params.id, 'bookingPause.until': { $gt: new Date() } }, { $set: { bookingPause: { until: null, forgivenAt: new Date() } } });
  if (!user) return res.status(404).json({ message: 'This account isn’t paused' });
  push.toUser(user._id, { title: 'Your account is active again', body: user.role === 'mechanic' ? 'You can take jobs again.' : 'You can book a mechanic again.', url: user.role === 'mechanic' ? '/mechanic/jobs' : '/request-service', tag: 'pause' });
  return res.json({ message: 'Pause ended' });
}));

module.exports = router;
