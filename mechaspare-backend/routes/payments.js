const express = require('express');
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const ServiceRequest = require('../models/ServiceRequest');
const Mechanic = require('../models/Mechanic');
const crypto = require('crypto');
const Payment = require('../models/Payment');
const payments = require('../services/payments');

const router = express.Router();

// Whole rupees on top of the price, all for the mechanic.
const tipRule = body('tip').optional().isInt({ min: 0, max: 10000 }).withMessage('A tip can be up to PKR 10,000').toInt();

// Payment validation
const paymentValidation = [
  body('amount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Amount must be a positive number'),
  body('method')
    .isIn(['cash', 'card', 'online'])
    .withMessage('Invalid payment method'),
  body('serviceRequestId')
    .isMongoId()
    .withMessage('Invalid service request ID'),
  tipRule
];

// @route   POST /api/payments/create-payment-intent
// @desc    Create payment intent for online payments
// @access  Private (Customer only)
router.post('/create-payment-intent', [
  body('amount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Amount must be a positive number'),
  body('serviceRequestId')
    .isMongoId()
    .withMessage('Invalid service request ID')
], validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const { serviceRequestId } = req.body;

  const serviceRequest = await ServiceRequest.findOne({
    _id: serviceRequestId,
    customer: req.user._id,
    status: { $in: ['completed', 'in_progress'] }
  });

  if (!serviceRequest) {
    return res.status(404).json({ message: 'Service request not found' });
  }
  if (serviceRequest.payment.status === 'paid') {
    return res.status(400).json({ message: 'Payment already processed' });
  }

  // Charge the agreed price, never an amount supplied by the client.
  const amount = serviceRequest.pricing.finalPrice ?? serviceRequest.pricing.customerOffer;

  // For now, we'll simulate Stripe payment intent creation
  // In production, you would integrate with Stripe or another payment processor
  const paymentIntent = {
    id: `pi_${Date.now()}`,
    client_secret: `pi_${Date.now()}_secret_${Math.random().toString(36).substr(2, 9)}`,
    amount: Math.round(amount * 100), // Convert to cents
    currency: 'pkr',
    status: 'requires_payment_method'
  };

  res.json({
    paymentIntent,
    message: 'Payment intent created successfully'
  });
}));

// @route   POST /api/payments/confirm-payment
// @desc    Confirm payment for a service
// @access  Private (Customer only)
router.post('/confirm-payment', paymentValidation, validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const { method, serviceRequestId, transactionId } = req.body;

  // Payment is only taken for finished work.
  const serviceRequest = await ServiceRequest.findOne({
    _id: serviceRequestId,
    customer: req.user._id,
    status: 'completed'
  }).populate('mechanic');

  if (!serviceRequest) {
    return res.status(404).json({ message: 'Completed service request not found' });
  }

  if (serviceRequest.payment.status === 'paid') {
    return res.status(400).json({ message: 'Payment already processed' });
  }

  const amount = serviceRequest.pricing.finalPrice ?? serviceRequest.pricing.customerOffer;
  if (req.body.amount !== undefined && Number(req.body.amount) !== Number(amount)) {
    return res.status(400).json({ message: `Payment amount must be ${amount}` });
  }

  const tip = req.body.tip || 0;

  // Update payment information
  serviceRequest.payment = {
    method,
    status: 'paid',
    transactionId: transactionId || `txn_${Date.now()}`,
    amount,
    tip,
    paidAt: new Date()
  };

  await serviceRequest.save();
  require('../utils/referrals').maybeRewardReferral(serviceRequest.customer);

  // Update mechanic earnings
  if (serviceRequest.mechanic) {
    const wallet = require('../utils/wallet');
    // The customer paid the mechanic, not us, so our fee comes out of the mechanic's wallet.
    await wallet.jobPaid(serviceRequest, { direct: true });
    const mechanic = serviceRequest.mechanic;
    const earned = amount - wallet.feesIn(serviceRequest);
    mechanic.earnings.pending = Math.max(0, mechanic.earnings.pending - earned);
    mechanic.earnings.paid += earned + tip;
    mechanic.earnings.total += tip;
    await mechanic.save();
  }

  res.json({
    message: 'Payment confirmed successfully',
    payment: serviceRequest.payment
  });
}));

// @route   GET /api/payments/history
// @desc    Get payment history for user
// @access  Private
router.get('/history', verifyToken, asyncHandler(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;

  let query = {};
  if (req.user.role === 'customer') {
    query.customer = req.user._id;
  } else if (req.user.role === 'mechanic') {
    const mechanic = await Mechanic.findOne({ user: req.user._id });
    if (mechanic) {
      query.mechanic = mechanic._id;
    }
  }

  const payments = await ServiceRequest.find({
    ...query,
    'payment.status': 'paid'
  })
  .populate('customer', 'name')
  .populate({ path: 'mechanic', select: 'user rating specialties', populate: { path: 'user', select: 'name' } })
  .sort({ 'payment.paidAt': -1 })
  .limit(limit * 1)
  .skip((page - 1) * limit)
  .select('payment vehicle issue createdAt');

  const total = await ServiceRequest.countDocuments({
    ...query,
    'payment.status': 'paid'
  });

  res.json({
    payments,
    pagination: {
      current: parseInt(page),
      pages: Math.ceil(total / limit),
      total
    }
  });
}));

// @route   POST /api/payments/refund
// @desc    Process refund for a service
// @access  Private (Admin only)
router.post('/refund', [
  body('serviceRequestId')
    .isMongoId()
    .withMessage('Invalid service request ID'),
  body('reason')
    .trim()
    .isLength({ min: 10, max: 200 })
    .withMessage('Refund reason must be between 10 and 200 characters')
], validate, verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const { serviceRequestId, reason, amount } = req.body;

  const serviceRequest = await ServiceRequest.findById(serviceRequestId);
  if (!serviceRequest) {
    return res.status(404).json({ message: 'Service request not found' });
  }

  if (serviceRequest.payment.status !== 'paid') {
    return res.status(400).json({ message: 'No payment to refund' });
  }

  const refundAmount = amount !== undefined ? Number(amount) : serviceRequest.payment.amount;
  if (!(refundAmount > 0) || refundAmount > serviceRequest.payment.amount) {
    return res.status(400).json({ message: `Refund amount must be between 0 and ${serviceRequest.payment.amount}` });
  }

  // Update payment status
  serviceRequest.payment.status = 'refunded';
  serviceRequest.payment.refundedAt = new Date();
  serviceRequest.payment.refundReason = reason;
  serviceRequest.payment.refundAmount = refundAmount;

  await serviceRequest.save();

  // Update mechanic earnings
  if (serviceRequest.mechanic) {
    const mechanic = await Mechanic.findById(serviceRequest.mechanic);
    if (mechanic) {
      mechanic.earnings.paid = Math.max(0, mechanic.earnings.paid - refundAmount);
      mechanic.earnings.total = Math.max(0, mechanic.earnings.total - refundAmount);
      await mechanic.save();
    }
  }

  res.json({
    message: 'Refund processed successfully',
    refund: {
      amount: refundAmount,
      reason,
      processedAt: serviceRequest.payment.refundedAt
    }
  });
}));

// @route   GET /api/payments/stats
// @desc    Get payment statistics
// @access  Private (Admin only)
router.get('/stats', verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  let dateFilter = {};
  if (startDate && endDate) {
    dateFilter['payment.paidAt'] = {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    };
  }

  const stats = await ServiceRequest.aggregate([
    { $match: { 'payment.status': 'paid', ...dateFilter } },
    {
      $group: {
        _id: null,
        totalRevenue: { $sum: '$payment.amount' },
        totalTransactions: { $sum: 1 },
        averageTransaction: { $avg: '$payment.amount' }
      }
    }
  ]);

  const paymentMethods = await ServiceRequest.aggregate([
    { $match: { 'payment.status': 'paid', ...dateFilter } },
    {
      $group: {
        _id: '$payment.method',
        count: { $sum: 1 },
        total: { $sum: '$payment.amount' }
      }
    }
  ]);

  res.json({
    stats: stats[0] || { totalRevenue: 0, totalTransactions: 0, averageTransaction: 0 },
    paymentMethods
  });
}));

// ---------------------------------------------------------------------------
// Online payments (JazzCash, Easypaisa, card, and a test page in development)
// ---------------------------------------------------------------------------

// A page that posts a form to the payment provider straight away.
const sendAutoPostForm = (res, action) => {
  const nonce = crypto.randomBytes(16).toString('base64');
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const inputs = Object.entries(action.fields).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
  res.set('Content-Security-Policy', `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; form-action https: http://localhost:*`);
  res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Taking you to payment…</title></head>
<body style="font-family:system-ui;padding:2rem;text-align:center"><p>Taking you to the payment page…</p>
<form id="f" method="POST" action="${esc(action.action)}">${inputs}<noscript><button type="submit">Continue to payment</button></noscript></form>
<script nonce="${nonce}">document.getElementById('f').submit();</script></body></html>`);
};

// @route   GET /api/payments/methods
// @desc    Online payment methods available on this server
router.get('/methods', (req, res) => {
  res.json({ methods: payments.availableMethods() });
});

// @route   POST /api/payments/checkout
// @desc    Start paying for a finished job or a parts order
router.post('/checkout', verifyToken, [
  body('kind').isIn(['service', 'order']),
  body('ref').isMongoId(),
  body('provider').isIn(['jazzcash', 'easypaisa', 'card', 'sandbox']),
  tipRule
], validate, asyncHandler(async (req, res) => {
  const { kind, ref, provider, tip } = req.body;
  try {
    // Come back to the website or app that started the payment, if it's one of ours.
    const origin = req.get('origin');
    const returnOrigin = origin && (req.app.get('allowedOrigins') || []).includes(origin) ? origin : undefined;
    const result = await payments.startPayment({ user: req.user, kind, ref, provider, tip, returnOrigin });
    if (result.error) return res.status(400).json({ message: result.error });
    return res.status(201).json({ paymentId: result.payment._id, action: result.action });
  } catch (err) {
    return res.status(502).json({ message: 'The payment provider didn’t respond. Try again or pick another method.' });
  }
}));

// @route   POST /api/payments/test/:id/complete
// @desc    Finish a test payment (development / demo only)
router.post('/test/:id/complete', verifyToken, [
  body('outcome').isIn(['paid', 'failed'])
], validate, asyncHandler(async (req, res) => {
  if (!payments.providers.sandbox.enabled()) return res.status(404).json({ message: 'Not found' });
  const payment = await Payment.findOne({ _id: req.params.id, user: req.user._id, provider: 'sandbox' });
  if (!payment) return res.status(404).json({ message: 'Payment not found' });
  const settled = await payments.settle({
    reference: payment.reference,
    paid: req.body.outcome === 'paid',
    providerRef: `TEST-${Date.now()}`,
    reason: 'Test payment declined',
    event: 'test-page'
  });
  res.json({ status: settled.status });
}));

// JazzCash posts the result here.
router.post('/return/jazzcash', asyncHandler(async (req, res) => {
  const r = payments.providers.jazzcash.verifyReturn(req.body || {});
  const payment = r.ok
    ? await payments.settle({ ...r, event: 'jazzcash-return', data: { code: req.body.pp_ResponseCode } })
    : await Payment.findOne({ reference: r.reference });
  res.redirect(303, payments.resultUrl(payment));
}));

// Easypaisa: first with an auth_token (continue to Confirm.jsf), then with the result.
router.get('/return/easypaisa', asyncHandler(async (req, res) => {
  const adapter = payments.providers.easypaisa;
  if (req.query.step === 'token' && req.query.auth_token) {
    return sendAutoPostForm(res, adapter.continueWithToken({ authToken: req.query.auth_token, returnUrl: `${payments.backendUrl()}/api/payments/return/easypaisa` }));
  }
  const r = await adapter.verifyReturn(req.query);
  let payment = null;
  if (r.ok && r.unconfirmed) {
    // Easypaisa said paid, but we couldn't confirm it: leave it pending for an admin.
    payment = await Payment.findOne({ reference: r.reference });
    if (payment && payment.status !== 'paid') {
      payment.log.push({ event: 'easypaisa-return-unconfirmed', data: { status: req.query.status } });
      payment.failureReason = 'Waiting for Easypaisa to confirm this payment';
      await payment.save();
    }
  } else if (r.ok) {
    payment = await payments.settle({ ...r, event: 'easypaisa-return', data: { status: req.query.status } });
  }
  return res.redirect(303, payments.resultUrl(payment));
}));

// Stripe Checkout comes back with ?session_id=...
router.get('/return/card', asyncHandler(async (req, res) => {
  let payment = null;
  try {
    const r = await payments.providers.card.verifyReturn(req.query);
    payment = await payments.settle({ ...r, event: 'card-return' });
  } catch (err) { /* shown as not paid */ }
  res.redirect(303, payments.resultUrl(payment));
}));

// The customer backed out on the provider's page.
router.get('/return/:provider/cancel', asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ reference: String(req.query.ref || '') });
  if (payment && ['initiated', 'pending'].includes(payment.status)) {
    payment.status = 'cancelled';
    payment.log.push({ event: 'cancelled' });
    await payment.save();
  }
  res.redirect(303, payments.resultUrl(payment));
}));

// @route   GET /api/payments/:id
// @desc    A payment's status (for the result page)
router.get('/:id', verifyToken, asyncHandler(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(404).json({ message: 'Payment not found' });
  const filter = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };
  const p = await Payment.findOne(filter).select('-log');
  if (!p) return res.status(404).json({ message: 'Payment not found' });
  res.json({ payment: p });
}));

module.exports = router;
