const express = require('express');
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const ServiceRequest = require('../models/ServiceRequest');
const { applyStatusChange, distanceKm } = require('../utils/serviceLifecycle');

const router = express.Router();

// Mechanic profile validation
const SPECIALTIES = ['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'AC', 'General'];

// Profile updates are partial: every field is optional, but whatever is sent must be valid.
const mechanicProfileValidation = [
  body('licenseNumber')
    .optional()
    .trim()
    .isLength({ min: 5, max: 20 })
    .withMessage('License number must be between 5 and 20 characters'),
  body('specialties')
    .optional()
    .isArray({ min: 1 })
    .withMessage('At least one specialty is required'),
  body('specialties.*')
    .trim()
    // Accept "engine" or "ENGINE" as well as "Engine".
    .customSanitizer((v) => SPECIALTIES.find((s) => s.toLowerCase() === String(v).toLowerCase()) || v)
    .isIn(SPECIALTIES)
    .withMessage(`Specialties must be from: ${SPECIALTIES.join(', ')}`),
  body('experience')
    .optional()
    .isInt({ min: 0, max: 50 })
    .withMessage('Experience must be between 0 and 50 years'),
  body('hourlyRate')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Hourly rate must be a positive number'),
  body('minPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Minimum price must be a positive number'),
  body('maxDistance')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Maximum distance must be between 1 and 100 km')
];

// @route   GET /api/mechanics/profile
// @desc    Get mechanic profile
// @access  Private (Mechanic only)
router.get('/profile', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id })
    .populate('user', 'name email phone avatar location');

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  res.json({ mechanic });
}));

// @route   PUT /api/mechanics/profile
// @desc    Update mechanic profile
// @access  Private (Mechanic only)
router.put('/profile', mechanicProfileValidation, validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  // Verification, ratings, earnings and job counters are admin/server controlled.
  const allowed = ['licenseNumber', 'specialties', 'experience', 'hourlyRate', 'minPrice', 'maxDistance', 'vehicle', 'documents'];
  const updateData = {};
  allowed.forEach((key) => {
    if (req.body[key] !== undefined) updateData[key] = req.body[key];
  });

  const mechanic = await Mechanic.findOneAndUpdate(
    { user: req.user._id },
    updateData,
    { new: true, runValidators: true }
  );

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  res.json({
    message: 'Profile updated successfully',
    mechanic
  });
}));

// @route   PUT /api/mechanics/availability
// @desc    Update mechanic availability
// @access  Private (Mechanic only)
router.put('/availability', [
  body('isAvailable')
    .isBoolean()
    .withMessage('isAvailable must be a boolean'),
  body('workingHours.start')
    .optional()
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
    .withMessage('Start time must be in HH:MM format'),
  body('workingHours.end')
    .optional()
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
    .withMessage('End time must be in HH:MM format'),
  body('workingDays')
    .optional()
    .isArray()
    .withMessage('Working days must be an array')
], validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const { isAvailable, workingHours, workingDays } = req.body;

  const updateData = {};
  if (typeof isAvailable === 'boolean') updateData['availability.isAvailable'] = isAvailable;
  if (workingHours) updateData['availability.workingHours'] = workingHours;
  if (workingDays) updateData['availability.workingDays'] = workingDays;

  const mechanic = await Mechanic.findOneAndUpdate(
    { user: req.user._id },
    updateData,
    { new: true, runValidators: true }
  );

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  res.json({
    message: 'Availability updated successfully',
    availability: mechanic.availability
  });
}));

// @route   PUT /api/mechanics/bank-details
// @desc    Update mechanic bank details
// @access  Private (Mechanic only)
router.put('/bank-details', [
  body('bankName').notEmpty().withMessage('Bank name is required'),
  body('accountNumber').notEmpty().withMessage('Account number is required'),
  body('accountTitle').notEmpty().withMessage('Account title is required')
], validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const { bankName, accountNumber, accountTitle, branchCode } = req.body;

  const mechanic = await Mechanic.findOneAndUpdate(
    { user: req.user._id },
    {
      'bankDetails.bankName': bankName,
      'bankDetails.accountNumber': accountNumber,
      'bankDetails.accountTitle': accountTitle,
      'bankDetails.branchCode': branchCode
    },
    { new: true }
  );

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  res.json({
    message: 'Bank details updated successfully',
    mechanic
  });
}));

// @route   GET /api/mechanics/available-jobs
// @desc    Get available (pending) jobs nearby
// @access  Private (Mechanic only)
router.get('/available-jobs', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const { maxDistance = 50 } = req.query; // km

  const mechanic = await Mechanic.findOne({ user: req.user._id }).populate('user', 'location');
  if (!mechanic || !mechanic.user.location) {
    return res.status(404).json({ message: 'Mechanic profile or location not found' });
  }

  // Find pending service requests within maxDistance
  const jobs = await ServiceRequest.find({
    status: 'pending',
    location: {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: mechanic.user.location.coordinates
        },
        $maxDistance: Number(maxDistance) * 1000 // meters
      }
    }
  }).populate('customer', 'name');

  // Calculate distance for each job
  const jobsWithDistance = jobs.map(job => {
    const distance = distanceKm(mechanic.user.location.coordinates, job.location.coordinates);
    const alreadyBid = job.bids.find((b) => String(b.mechanic) === String(mechanic._id));

    return {
      _id: job._id,
      issue: job.issue || 'General Service',
      serviceType: job.serviceType,
      isEmergency: job.isEmergency,
      vehicle: `${job.vehicle.make} ${job.vehicle.model}${job.vehicle.year ? ` (${job.vehicle.year})` : ''}`,
      vehicleType: job.vehicle.make,
      customerName: job.customer?.name,
      coordinates: job.location.coordinates,
      myBid: alreadyBid ? alreadyBid.price : null,
      location: job.location.address || 'Unknown Location',
      distance: Math.round(distance * 10) / 10, // Round to 1 decimal
      customerOffer: job.pricing.customerOffer,
      createdAt: job.createdAt
    };
  });

  res.json({ jobs: jobsWithDistance });
}));

// @route   POST /api/mechanics/jobs/:jobId/bid
// @desc    Mechanic bids on a pending job (Accept or Counter)
// @access  Private (Mechanic only)
router.post('/jobs/:jobId/bid', [
  body('amount')
    .isFloat({ min: 0 })
    .withMessage('Amount must be a positive number')
], validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const { amount } = req.body;
  const mechanic = await Mechanic.findOne({ user: req.user._id });

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }
  if (mechanic.verificationStatus !== 'approved' || !mechanic.isActive) {
    return res.status(403).json({ message: 'Your profile must be approved by an admin before you can bid' });
  }

  // Find the job - must be pending and not yet assigned
  const job = await ServiceRequest.findOne({
    _id: req.params.jobId,
    status: 'pending'
  });

  if (!job) {
    return res.status(404).json({ message: 'Job not found or no longer available' });
  }

  // Add bid to the bids array
  const bid = {
    mechanic: mechanic._id,
    price: amount,
    status: amount <= job.pricing.customerOffer ? 'accepted' : 'pending',
    createdAt: new Date()
  };

  // Check if mechanic already bid
  const existingBidIndex = job.bids.findIndex(b => b.mechanic.toString() === mechanic._id.toString());
  if (existingBidIndex > -1) {
    job.bids[existingBidIndex] = bid;
  } else {
    job.bids.push(bid);
  }

  await job.save();

  // Populate details for response
  await job.populate('customer', 'name');

  const io = req.app.get('io');
  if (io) {
    io.to(`user-${job.customer._id}`).emit('new-bid', { serviceRequestId: job._id, mechanicId: mechanic._id, price: amount });
  }

  res.json({
    message: amount <= job.pricing.customerOffer ? 'Job accepted successfully' : 'Counter offer sent successfully',
    job
  });
}));

// @route   GET /api/mechanics/jobs
// @desc    Get mechanic's jobs
// @access  Private (Mechanic only)
router.get('/jobs', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 10 } = req.query;

  const mechanic = await Mechanic.findOne({ user: req.user._id });
  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  const query = { mechanic: mechanic._id };
  if (status) query.status = status;

  const jobs = await ServiceRequest.find(query)
    .populate('customer', 'name phone location')
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await ServiceRequest.countDocuments(query);

  res.json({
    jobs,
    pagination: {
      current: parseInt(page),
      pages: Math.ceil(total / limit),
      total
    }
  });
}));

// @route   GET /api/mechanics/jobs/:jobId
// @desc    Get specific job details
// @access  Private (Mechanic only)
router.get('/jobs/:jobId', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id });
  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  const job = await ServiceRequest.findOne({
    _id: req.params.jobId,
    mechanic: mechanic._id
  }).populate('customer', 'name phone location');

  if (!job) {
    return res.status(404).json({ message: 'Job not found' });
  }

  res.json({ job });
}));

// @route   PUT /api/mechanics/jobs/:jobId/accept
// @desc    Accept a job
// @access  Private (Mechanic only)
router.put('/jobs/:jobId/accept', [
  body('finalPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Final price must be a positive number')
], validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id });
  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  const job = await ServiceRequest.findOne({
    _id: req.params.jobId,
    mechanic: mechanic._id,
    status: 'assigned'
  });

  if (!job) {
    return res.status(404).json({ message: 'Job not found or already processed' });
  }

  // Accepting means accepting the price the customer booked at. To change it,
  // the mechanic sends a counter-offer instead.
  job.status = 'accepted';
  if (job.pricing.finalPrice == null) {
    job.pricing.finalPrice = req.body.finalPrice ?? job.pricing.mechanicPrice ?? job.pricing.customerOffer;
  }
  job.pricing.mechanicPrice = job.pricing.finalPrice;
  await job.save();

  const io = req.app.get('io');
  if (io) {
    io.to(`user-${job.customer}`).emit('service-status-updated', { serviceRequestId: job._id, status: 'accepted', timestamp: new Date() });
  }

  res.json({
    message: 'Job accepted successfully',
    job
  });
}));

// @route   PUT /api/mechanics/jobs/:jobId/counter-offer
// @desc    Make a counter offer
// @access  Private (Mechanic only)
router.put('/jobs/:jobId/counter-offer', [
  body('amount')
    .isFloat({ min: 0 })
    .withMessage('Amount must be a positive number')
], validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id });
  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  const job = await ServiceRequest.findOne({
    _id: req.params.jobId,
    mechanic: mechanic._id,
    status: 'assigned'
  });

  if (!job) {
    return res.status(404).json({ message: 'Job not found or not in assigned state' });
  }

  // Status stays 'assigned' until the customer accepts via /services/:id/accept-offer.
  job.pricing.mechanicPrice = req.body.amount;
  await job.save();

  const io = req.app.get('io');
  if (io) {
    io.to(`user-${job.customer}`).emit('counter-offer', { serviceRequestId: job._id, price: req.body.amount });
  }

  res.json({
    message: 'Counter offer sent successfully',
    job
  });
}));

// @route   PUT /api/mechanics/jobs/:jobId/status
// @desc    Update job status
// @access  Private (Mechanic only)
router.put('/jobs/:jobId/status', [
  body('status')
    .isIn(['on_the_way', 'arrived', 'in_progress', 'completed'])
    .withMessage('Invalid status'),
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Notes cannot exceed 500 characters'),
  body('finalPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Final price must be a positive number')
], validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id });
  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  const job = await ServiceRequest.findOne({
    _id: req.params.jobId,
    mechanic: mechanic._id
  });

  if (!job) {
    return res.status(404).json({ message: 'Job not found' });
  }

  const { status, notes, finalPrice } = req.body;

  // Enforces the step order and credits earnings once, on completion.
  const error = await applyStatusChange(job, status, { finalPrice, notes });
  if (error) {
    return res.status(400).json({ message: error });
  }
  await job.save();

  const io = req.app.get('io');
  if (io) {
    io.to(`user-${job.customer}`).emit('service-status-updated', { serviceRequestId: job._id, status, timestamp: new Date() });
  }

  res.json({
    message: 'Job status updated successfully',
    job
  });
}));

// @route   GET /api/mechanics/earnings
// @desc    Get mechanic earnings
// @access  Private (Mechanic only)
router.get('/earnings', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id });
  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  // Calculate today's earnings
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  const todayStats = await ServiceRequest.aggregate([
    {
      $match: {
        mechanic: mechanic._id,
        status: 'completed',
        updatedAt: { $gte: startOfDay, $lte: endOfDay }
      }
    },
    {
      $group: {
        _id: null,
        totalEarnings: { $sum: "$pricing.finalPrice" },
        count: { $sum: 1 }
      }
    }
  ]);

  res.json({
    earnings: mechanic.earnings,
    totalJobs: mechanic.totalJobs,
    completedJobs: mechanic.completedJobs,
    todayEarnings: todayStats[0]?.totalEarnings || 0,
    todayJobs: todayStats[0]?.count || 0,
    rating: mechanic.rating
  });
}));

// @route   GET /api/mechanics/reviews
// @desc    Get mechanic reviews
// @access  Private (Mechanic only)
router.get('/reviews', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id })
    .populate('reviews.user', 'name avatar');

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  // Newest first, flattened into what the reviews page shows.
  const reviews = [...mechanic.reviews]
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .map((r) => ({
      _id: r._id,
      customerName: r.user?.name || 'Customer',
      customerAvatar: r.user?.avatar,
      rating: r.rating,
      comment: r.comment || '',
      date: r.createdAt,
      serviceRequest: r.serviceRequest
    }));

  res.json({
    reviews,
    rating: mechanic.rating,
    stats: {
      averageRating: Math.round((mechanic.rating?.average || 0) * 10) / 10,
      totalReviews: mechanic.rating?.count || reviews.length
    }
  });
}));

module.exports = router;
