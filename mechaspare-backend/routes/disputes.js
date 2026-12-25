// routes/disputes.js
// Customers report a problem with a job or order; admins resolve and can refund.
const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Dispute = require('../models/Dispute');
const ServiceRequest = require('../models/ServiceRequest');
const Order = require('../models/Order');
const { refund } = require('../utils/refunds');

const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const rules = require('../utils/jobRules');
const { withdrawOffers } = require('../utils/offers');
const { notifyAdmins } = require('../utils/notifyAdmins');
const { say } = require('../utils/messages');

/** A report about someone's safety: neither account can be used for new jobs until an admin has looked. */
const freezeBoth = async (dispute, job, io) => {
  const mechanic = await Mechanic.findById(job.mechanic).select('user');
  if (!mechanic) return;
  const people = [job.customer, mechanic.user];
  await Promise.all(people.map((p) => rules.pause(p, rules.UNTIL_REVIEWED(), 'review')));
  await Dispute.updateOne({ _id: dispute._id }, { $set: { froze: true } });
  await withdrawOffers(io, mechanic._id);
  const push = require('../services/pushService');
  people.forEach((p) => push.toUser(p, { title: say('Your account is on hold'), body: say('Our team is looking into a safety report about your job. We’ll contact you.'), url: '/support', tag: 'pause' }));
  notifyAdmins({ title: 'Safety report', body: `${job.issue}: both accounts are on hold until you decide.`, url: '/admin/problems', tag: `dispute-${dispute._id}`, button: 'Decide' }).catch(() => {});
};
const unfreeze = async (dispute) => {
  const job = await ServiceRequest.findById(dispute.ref).select('customer mechanic').lean();
  const mechanic = await Mechanic.findById(job?.mechanic).select('user').lean();
  for (const person of [job?.customer, mechanic?.user].filter(Boolean)) {
    // Still part of another safety report?
    const jobs = await ServiceRequest.find({ $or: [{ customer: person }, ...(mechanic && String(person) === String(mechanic.user) ? [{ mechanic: job.mechanic }] : [])] }).distinct('_id');
    if (await Dispute.exists({ _id: { $ne: dispute._id }, status: 'open', froze: true, ref: { $in: jobs } })) continue;
    await User.updateOne({ _id: person, 'bookingPause.reason': 'review' }, { $set: { 'bookingPause.until': null } });
  }
};

const router = express.Router();

// @route   POST /api/disputes  { kind, ref, reason, details }
router.post('/', verifyToken, authorize('customer', 'mechanic'), [
  body('kind').isIn(['service', 'order']),
  body('ref').isMongoId(),
  body('reason').isIn(['not_fixed', 'overcharged', 'no_show', 'damage', 'behaviour', 'wrong_part', 'not_delivered', 'safety', 'other']),
  body('details').trim().isLength({ min: 10, max: 2000 }).withMessage('Tell us what happened (at least 10 characters)')
], validate, asyncHandler(async (req, res) => {
  const { kind, ref, reason, details } = req.body;
  const byMechanic = req.user.role === 'mechanic';
  const me = byMechanic ? { mechanic: (await Mechanic.findOne({ user: req.user._id }).select('_id'))?._id } : { customer: req.user._id };
  if (byMechanic && (kind !== 'service' || !me.mechanic)) return res.status(404).json({ message: 'We couldn’t find that job or order on your account' });
  const owns = kind === 'service'
    ? await ServiceRequest.findOne({ _id: ref, ...me, status: { $in: ['completed', 'cancelled', 'in_progress', 'arrived', 'on_the_way'] } })
    : await Order.exists({ _id: ref, user: req.user._id });
  if (!owns) return res.status(404).json({ message: 'We couldn’t find that job or order on your account' });
  const reportedBy = byMechanic ? 'mechanic' : 'customer';
  if (await Dispute.exists({ kind, ref, status: 'open', reportedBy: byMechanic ? 'mechanic' : { $ne: 'mechanic' } })) return res.status(400).json({ message: 'You already reported this. We’ll be in touch.' });
  const dispute = await Dispute.create({ customer: byMechanic ? owns.customer : req.user._id, reportedBy, kind, ref, reason, details });
  if (kind === 'service' && reason === 'safety' && owns.mechanic) await freezeBoth(dispute, owns, req.app.get('io'));
  res.status(201).json({ dispute });
}));

// @route   GET /api/disputes/mine
router.get('/mine', verifyToken, asyncHandler(async (req, res) => {
  const disputes = await Dispute.find({ customer: req.user._id, reportedBy: { $ne: 'mechanic' } }).sort({ createdAt: -1 }).lean();
  res.json({ disputes });
}));

// @route   GET /api/disputes?status=open   admin
router.get('/', verifyToken, authorize('admin'), [query('status').optional().isIn(['open', 'resolved', 'rejected'])], validate, asyncHandler(async (req, res) => {
  const filter = req.query.status ? { status: req.query.status } : {};
  const disputes = await Dispute.find(filter).populate('customer', 'name email phone').sort({ createdAt: -1 }).limit(200).lean();
  // Attach what each one is about.
  const jobs = await ServiceRequest.find({ _id: { $in: disputes.filter((d) => d.kind === 'service').map((d) => d.ref) } })
    .select('issue pricing payment status mechanic images photos extras').populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name' } }).lean();
  const orders = await Order.find({ _id: { $in: disputes.filter((d) => d.kind === 'order').map((d) => d.ref) } }).select('items total paymentStatus paymentMethod orderStatus').lean();
  const byId = new Map([...jobs, ...orders].map((x) => [String(x._id), x]));
  res.json({
    disputes: disputes.map((d) => {
      const t = byId.get(String(d.ref));
      const about = !t ? null : d.kind === 'service'
        ? { title: t.issue, amount: t.payment?.amount ?? t.pricing?.finalPrice, paid: t.payment?.status, method: t.payment?.method, mechanic: t.mechanic?.user?.name, extras: (t.extras || []).map(({ label, amount, status, photo }) => ({ label, amount, status, photo })), photos: { problem: t.images || [], before: t.photos?.before || [], after: t.photos?.after || [] } }
        : { title: t.items.map((i) => i.name).join(', '), amount: t.total, paid: t.paymentStatus, method: t.paymentMethod, status: t.orderStatus };
      return { ...d, about };
    })
  });
}));

// @route   PUT /api/disputes/:id/resolve  { status, resolution, refundAmount, refundMethod }   admin
router.put('/:id/resolve', verifyToken, authorize('admin'), [
  param('id').isMongoId(),
  body('status').isIn(['resolved', 'rejected']),
  body('resolution').trim().isLength({ min: 5, max: 1000 }).withMessage('Write what you decided (the customer sees this)'),
  body('refundAmount').optional({ values: 'falsy' }).isFloat({ min: 1 }),
  body('refundMethod').optional().isIn(['original', 'credit', 'none'])
], validate, asyncHandler(async (req, res) => {
  const dispute = await Dispute.findById(req.params.id);
  if (!dispute) return res.status(404).json({ message: 'Dispute not found' });
  if (dispute.status !== 'open') return res.status(400).json({ message: 'This dispute is already closed' });

  let refundNote = '';
  const method = req.body.refundMethod || 'none';
  if (req.body.status === 'resolved' && method !== 'none' && req.body.refundAmount) {
    const r = await refund({ kind: dispute.kind, ref: dispute.ref, amount: req.body.refundAmount, method, reason: req.body.resolution, adminId: req.user._id });
    if (r.error) return res.status(400).json({ message: r.error });
    dispute.refund = { amount: r.amount, method, at: new Date() };
    refundNote = r.note;
  }
  dispute.status = req.body.status;
  dispute.resolution = req.body.resolution;
  dispute.resolvedBy = req.user._id;
  dispute.resolvedAt = new Date();
  await dispute.save();
  if (dispute.froze) await unfreeze(dispute);
  if (dispute.reportedBy === 'mechanic') {
    const job = await ServiceRequest.findById(dispute.ref).select('mechanic').lean();
    require('../services/pushService').toMechanic(job?.mechanic, { title: say('Update on your report'), body: req.body.resolution, url: '/mechanic/jobs', tag: `dispute-${dispute._id}` });
    return res.json({ dispute, refundNote });
  }

  require('../services/pushService').toUser(dispute.customer, {
    title: req.body.status === 'resolved' ? say('Your report was resolved') : say('Update on your report'),
    body: [req.body.resolution, dispute.refund?.amount && say(method === 'credit' ? 'Refund: {price} as MechaSpare credit.' : 'Refund: {price}.', { price: `PKR ${dispute.refund.amount.toLocaleString('en-US')}` })],
    url: dispute.kind === 'service' ? `/track/${dispute.ref}` : '/history?tab=orders',
    tag: `dispute-${dispute._id}`
  });
  res.json({ dispute, refundNote });
}));

module.exports = router;
