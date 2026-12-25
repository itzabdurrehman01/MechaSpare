// routes/receipts.js
// PDF receipts. The website asks for a link while signed in; the link works for
// 15 minutes, so a phone app can hand it to the browser without a password.
const express = require('express');
const jwt = require('jsonwebtoken');
const { body } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const { findMechanicIdForUser, getServiceAccess } = require('../utils/serviceLifecycle');
const { jobReceipt, orderReceipt, writeReceipt } = require('../utils/receipt');
const ServiceRequest = require('../models/ServiceRequest');
const Order = require('../models/Order');
const Settings = require('../models/Settings');

const router = express.Router();
const FOR = 'receipt';

// @route   POST /api/receipts  { kind: 'job' | 'order', ref }
router.post('/', verifyToken, [body('kind').isIn(['job', 'order']), body('ref').isMongoId()], validate, asyncHandler(async (req, res) => {
  const { kind, ref } = req.body;
  let ok;
  if (kind === 'job') {
    const job = await ServiceRequest.findOne({ _id: ref, status: 'completed' }).select('customer mechanic bids');
    const access = job && getServiceAccess(req.user, job, await findMechanicIdForUser(req.user));
    ok = access && (access.isCustomer || access.isAssignedMechanic || access.isAdmin);
  } else {
    ok = await Order.exists({ _id: ref, orderStatus: { $ne: 'cancelled' }, ...(req.user.role === 'admin' ? {} : { user: req.user._id }) });
  }
  if (!ok) return res.status(404).json({ message: 'There’s no receipt for this yet' });
  return res.json({ path: `/receipts/${jwt.sign({ for: FOR, kind, ref }, process.env.JWT_SECRET, { expiresIn: '15m' })}` });
}));

// @route   GET /api/receipts/:token
router.get('/:token', asyncHandler(async (req, res) => {
  let link;
  try { link = jwt.verify(req.params.token, process.env.JWT_SECRET); } catch { link = null; }
  if (link?.for !== FOR) return res.status(404).type('text').send('This link has expired. Open MechaSpare and download the receipt again.');
  const doc = link.kind === 'job'
    ? await ServiceRequest.findById(link.ref).populate('customer', 'name').populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name' } }).lean()
    : await Order.findById(link.ref).lean();
  if (!doc) return res.status(404).type('text').send('This receipt wasn’t found.');
  const s = await Settings.current();
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="mechaspare-${link.kind}-${String(doc._id).slice(-6)}.pdf"`, 'Cache-Control': 'private, no-store' });
  return writeReceipt(link.kind === 'job' ? jobReceipt(doc) : orderReceipt(doc), res, { phone: s.supportPhone, email: s.supportEmail });
}));

module.exports = router;
