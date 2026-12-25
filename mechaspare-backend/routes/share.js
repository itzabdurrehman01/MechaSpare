// routes/share.js
// "Share my trip": a private link family can open without an account, showing
// the job's status and the mechanic's position. Stops working an hour after the job ends.

const crypto = require('crypto');
const express = require('express');
const { verifyToken, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const ServiceRequest = require('../models/ServiceRequest');

const router = express.Router();
/** The person's own job: either side can share it with family. */
const mine = async (req) => (req.user.role === 'mechanic'
  ? { _id: req.params.id, mechanic: (await require('../models/Mechanic').findOne({ user: req.user._id }).select('_id'))?._id || null }
  : { _id: req.params.id, customer: req.user._id });
const ENDED = ['completed', 'cancelled'];

// @route   POST /api/share/job/:id   (the customer or the mechanic on the job)
router.post('/job/:id', verifyToken, authorize('customer', 'mechanic'), asyncHandler(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(404).json({ message: 'Job not found' });
  const job = await ServiceRequest.findOne(await mine(req));
  if (!job) return res.status(404).json({ message: 'Job not found' });
  if (ENDED.includes(job.status)) return res.status(400).json({ message: 'This job has ended' });
  if (!job.share?.token) {
    job.share = { token: crypto.randomBytes(18).toString('base64url'), createdAt: new Date() };
    await job.save();
  }
  res.json({ path: `/share/${job.share.token}` });
}));

// @route   DELETE /api/share/job/:id   stop sharing
router.delete('/job/:id', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  await ServiceRequest.updateOne({ _id: req.params.id, customer: req.user._id }, { $unset: { share: 1 } });
  res.json({ message: 'Sharing stopped' });
}));

// @route   GET /api/share/:token   public, read-only
router.get('/:token', asyncHandler(async (req, res) => {
  const token = String(req.params.token || '');
  if (!/^[\w-]{20,40}$/.test(token)) return res.status(404).json({ message: 'This link isn’t valid' });
  const job = await ServiceRequest.findOne({ 'share.token': token })
    .select('status vehicle location mechanic updatedAt isScheduled scheduleDate customer')
    .populate({ path: 'mechanic', select: 'user vehicle', populate: { path: 'user', select: 'name location' } })
    .populate('customer', 'name')
    .lean();
  if (!job) return res.status(404).json({ message: 'This link isn’t valid' });
  if (ENDED.includes(job.status) && Date.now() - new Date(job.updatedAt).getTime() > 3600_000) {
    return res.status(410).json({ message: 'This trip has ended' });
  }
  const m = job.mechanic;
  const pos = m?.user?.location?.coordinates;
  res.json({
    status: job.status,
    customerFirstName: (job.customer?.name || '').split(' ')[0],
    mechanicFirstName: (m?.user?.name || '').split(' ')[0] || null,
    mechanicVehicle: m?.vehicle ? [m.vehicle.make, m.vehicle.model, m.vehicle.color, m.vehicle.plateNumber].filter(Boolean).join(' ') : null,
    mechanicPosition: Array.isArray(pos) && pos.length === 2 && ['accepted', 'on_the_way', 'arrived', 'in_progress'].includes(job.status) ? pos : null,
    destination: job.location?.coordinates,
    address: job.location?.address,
    scheduleDate: job.isScheduled ? job.scheduleDate : null,
    updatedAt: job.updatedAt
  });
}));

module.exports = router;
