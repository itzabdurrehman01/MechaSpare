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

const { say } = require('../utils/messages');

const router = express.Router();

// @route   POST /api/disputes  { kind, ref, reason, details }
router.post('/', verifyToken, authorize('customer'), [
  body('kind').isIn(['service', 'order']),
  body('ref').isMongoId(),
  body('reason').isIn(['not_fixed', 'overcharged', 'no_show', 'damage', 'behaviour', 'wrong_part', 'not_delivered', 'other']),
  body('details').trim().isLength({ min: 10, max: 2000 }).withMessage('Tell us what happened (at least 10 characters)')
], validate, asyncHandler(async (req, res) => {
  const { kind, ref, reason, details } = req.body;
  const owns = kind === 'service'
    ? await ServiceRequest.exists({ _id: ref, customer: req.user._id, status: { $in: ['completed', 'cancelled', 'in_progress', 'arrived'] } })
    : await Order.exists({ _id: ref, user: req.user._id });
  if (!owns) return res.status(404).json({ message: 'We couldn’t find that job or order on your account' });
  if (await Dispute.exists({ kind, ref, status: 'open' })) return res.status(400).json({ message: 'You already reported this. We’ll be in touch.' });
  const dispute = await Dispute.create({ customer: req.user._id, kind, ref, reason, details });
  res.status(201).json({ dispute });
}));

// @route   GET /api/disputes/mine
router.get('/mine', verifyToken, asyncHandler(async (req, res) => {
  const disputes = await Dispute.find({ customer: req.user._id }).sort({ createdAt: -1 }).lean();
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

  require('../services/pushService').toUser(dispute.customer, {
    title: req.body.status === 'resolved' ? say('Your report was resolved') : say('Update on your report'),
    body: [req.body.resolution, dispute.refund?.amount && say(method === 'credit' ? 'Refund: {price} as MechaSpare credit.' : 'Refund: {price}.', { price: `PKR ${dispute.refund.amount.toLocaleString('en-US')}` })],
    url: dispute.kind === 'service' ? `/track/${dispute.ref}` : '/history?tab=orders',
    tag: `dispute-${dispute._id}`
  });
  res.json({ dispute, refundNote });
}));

module.exports = router;
