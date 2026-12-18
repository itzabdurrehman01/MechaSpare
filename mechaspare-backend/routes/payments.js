const express = require('express');
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const ServiceRequest = require('../models/ServiceRequest');
const Mechanic = require('../models/Mechanic');

const router = express.Router();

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
    .withMessage('Invalid service request ID')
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

  // Update payment information
  serviceRequest.payment = {
    method,
    status: 'paid',
    transactionId: transactionId || `txn_${Date.now()}`,
    amount,
    paidAt: new Date()
  };

  await serviceRequest.save();

  // Update mechanic earnings
  if (serviceRequest.mechanic) {
    const mechanic = serviceRequest.mechanic;
    mechanic.earnings.pending = Math.max(0, mechanic.earnings.pending - amount);
    mechanic.earnings.paid += amount;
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

module.exports = router;
