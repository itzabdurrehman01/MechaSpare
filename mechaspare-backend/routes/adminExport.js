// routes/adminExport.js
// Orders and earnings as files for Excel. Mounted inside the admin routes, so only admins get here.
const express = require('express');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendCsv, readPeriod, pkDate } = require('../utils/csv');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const ServiceRequest = require('../models/ServiceRequest');
const Settings = require('../models/Settings');

const router = express.Router();
const period = (req, res, next) => {
  req.period = readPeriod(req.query);
  return req.period.error ? res.status(400).json({ message: req.period.error }) : next();
};
const fileName = (what, { from, to }) => `mechaspare-${what}-${pkDate(from)}-to-${pkDate(to)}.csv`;
const sum = (rows, i) => rows.reduce((t, r) => t + (Number(r[i]) || 0), 0);

// @route   GET /api/admin/export/orders?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get('/orders', period, asyncHandler(async (req, res) => {
  const { from, to } = req.period;
  const orders = await Order.find({ createdAt: { $gte: from, $lte: to } }).populate('user', 'name email').sort({ createdAt: 1 }).lean();
  const rows = orders.map((o) => {
    const a = o.shippingAddress || {};
    return [pkDate(o.createdAt), String(o._id).slice(-6).toUpperCase(), a.fullName || o.user?.name, a.phone, o.user?.email, a.city,
      o.items.map((i) => `${i.quantity} x ${i.name}`).join('; '), o.subtotal, o.shippingFee, o.discount, o.total, o.paymentMethod, o.paymentStatus, o.orderStatus, o.refundedAmount || 0];
  });
  const kept = rows.filter((r) => r[13] !== 'cancelled');
  return sendCsv(res, fileName('orders', req.period), [
    ['Date', 'Order', 'Customer', 'Phone', 'Email', 'City', 'Parts', 'Parts price (PKR)', 'Delivery (PKR)', 'Discount (PKR)', 'Total (PKR)', 'Paid by', 'Payment', 'Status', 'Refunded (PKR)'],
    ...rows,
    [],
    ['Total', `${kept.length} orders, without cancelled ones`, '', '', '', '', '', ...[7, 8, 9, 10].map((i) => sum(kept, i)), '', '', '', sum(rows, 14)]
  ]);
}));

// @route   GET /api/admin/export/earnings?from=&to=
// @desc    Finished jobs with MechaSpare's fee and what the mechanic earned
router.get('/earnings', period, asyncHandler(async (req, res) => {
  const { from, to } = req.period;
  const jobs = await ServiceRequest.find({ status: 'completed', completionTime: { $gte: from, $lte: to } })
    .select('issue vehicle pricing payment completionTime customer mechanic location')
    .populate('customer', 'name').populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name' } })
    .sort({ completionTime: 1 }).lean();
  const online = await Payment.find({ kind: 'service', ref: { $in: jobs.map((j) => j._id) }, status: { $in: ['paid', 'refunded'] } }).select('ref feePercent').lean();
  const rateFor = new Map(online.map((p) => [String(p.ref), p.feePercent]));
  const { commissionPercent = 0 } = await Settings.current();
  const rows = jobs.map((j) => {
    const price = j.payment?.amount ?? j.pricing?.finalPrice ?? 0;
    const refund = j.payment?.refundAmount || 0;
    const tip = j.payment?.tip || 0;
    const fee = Math.round(Math.max(0, price - refund) * (rateFor.get(String(j._id)) ?? commissionPercent) / 100);
    return [pkDate(j.completionTime), String(j._id).slice(-6).toUpperCase(), j.issue, [j.vehicle?.make, j.vehicle?.model].filter(Boolean).join(' '),
      j.customer?.name, j.mechanic?.user?.name, j.location?.city || j.location?.address, price, tip, refund, fee, price + tip - refund - fee,
      j.payment?.status === 'pending' ? '' : j.payment?.method, j.payment?.status === 'pending' ? 'not paid' : j.payment?.status];
  });
  return sendCsv(res, fileName('earnings', req.period), [
    ['Date', 'Job', 'Problem', 'Car', 'Customer', 'Mechanic', 'City', 'Price (PKR)', 'Tip (PKR)', 'Refunded (PKR)', 'MechaSpare fee (PKR)', 'Mechanic earned (PKR)', 'Paid by', 'Payment'],
    ...rows,
    [],
    ['Total', `${rows.length} jobs`, '', '', '', '', '', ...[7, 8, 9, 10, 11].map((i) => sum(rows, i)), '', '']
  ]);
}));

module.exports = router;
