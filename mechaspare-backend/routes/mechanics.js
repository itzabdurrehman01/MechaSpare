const express = require('express');
const push = require('../services/pushService');

const pkr = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const ServiceRequest = require('../models/ServiceRequest');
const { applyStatusChange, distanceKm } = require('../utils/serviceLifecycle');
const { REQUEST_TTL_MS, ACTIVE_STATUSES, jobSummary, formatOffer, hasActiveJob } = require('../utils/jobDispatch');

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

  // Find recent open requests within maxDistance
  const jobs = await ServiceRequest.find({
    status: 'pending',
    createdAt: { $gte: new Date(Date.now() - REQUEST_TTL_MS) },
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
  const jobsWithDistance = jobs
    .map((job) => {
      const myBid = job.bids.find((b) => String(b.mechanic) === String(mechanic._id));
      return {
        ...jobSummary(job, mechanic.user.location.coordinates),
        vehicleType: job.vehicle.make,
        customerName: job.customer?.name,
        myBid: myBid ? myBid.price : null,
        myBidStatus: myBid ? myBid.status : null
      };
    })
    // A customer who declined this mechanic's offer doesn't see them again on that job.
    .filter((job) => job.myBidStatus !== 'rejected');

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
  if (Number(amount) < 100) {
    return res.status(400).json({ message: 'Offers start at PKR 100' });
  }
  if (await hasActiveJob(mechanic._id)) {
    return res.status(409).json({ message: 'Finish your current job before making new offers' });
  }

  // Find the job - must be pending and not yet assigned
  const job = await ServiceRequest.findOne({
    _id: req.params.jobId,
    status: 'pending'
  });

  if (!job) {
    return res.status(404).json({ message: 'Job not found or no longer available' });
  }

  // Every offer waits for the customer to choose (they may get several).
  const price = Math.round(Number(amount));
  const existing = job.bids.find((b) => String(b.mechanic) === String(mechanic._id));
  if (existing && existing.status === 'rejected') {
    return res.status(409).json({ message: 'The customer declined your offer on this job' });
  }
  if (existing) {
    existing.price = price;
    existing.status = 'pending';
    existing.createdAt = new Date();
  } else {
    job.bids.push({ mechanic: mechanic._id, price, status: 'pending', createdAt: new Date() });
  }
  await job.save();

  const saved = job.bids.find((b) => String(b.mechanic) === String(mechanic._id));
  await mechanic.populate('user', 'name avatar location');
  const offer = formatOffer({ ...saved.toObject(), mechanic }, job);

  const io = req.app.get('io');
  if (io) {
    io.to(`user-${job.customer}`).emit('new-offer', { serviceRequestId: job._id, offer });
    io.to(`service-${job._id}`).emit('new-offer', { serviceRequestId: job._id, offer });
  }
  push.toUser(job.customer, {
    title: `New offer: ${pkr(price)}`,
    body: `${offer.mechanic.name} can be with you${offer.eta ? ` in about ${offer.eta} min` : ' soon'}. Open MechaSpare to accept.`,
    url: '/request-service',
    tag: `offers-${job._id}`
  });

  res.json({
    message: price === job.pricing.customerOffer
      ? 'Offer sent at the customer\'s price'
      : 'Your price was sent to the customer',
    offer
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
  push.toUser(job.customer, {
    title: `Counter-offer: ${pkr(req.body.amount)}`,
    body: `${req.user.name || 'A mechanic'} offered a different price for your job.`,
    url: '/request-service',
    tag: `offers-${job._id}`
  });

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
  const who = (req.user.name || 'Your mechanic').split(' ')[0];
  const statusNote = {
    on_the_way: { title: `${who} is on the way`, body: 'Watch them come to you on the map.' },
    arrived: { title: `${who} has arrived`, body: 'Your mechanic is at your car.' },
    in_progress: { title: 'Work has started', body: `${who} is working on your car.` },
    completed: { title: 'Job done', body: `Pay ${pkr(job.pricing?.finalPrice)} to finish, then rate ${who}.` },
    cancelled: { title: 'Your job was cancelled', body: `${who} can't make it. Request again to get new offers.` }
  }[status];
  if (statusNote) push.toUser(job.customer, { ...statusNote, url: `/track/${job._id}`, tag: `job-${job._id}` });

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

// @route   PUT /api/mechanics/location
// @desc    Mechanic's current position (sent periodically while online)
// @access  Private (Mechanic only)
router.put('/location', [
  body('lat').isFloat({ min: -90, max: 90 }),
  body('lng').isFloat({ min: -180, max: 180 })
], validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const coords = [Number(req.body.lat), Number(req.body.lng)];
  await User.updateOne(
    { _id: req.user._id },
    { $set: { 'location.type': 'Point', 'location.coordinates': coords } }
  );

  // Share with the customer of the job in progress, if any.
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('_id');
  const active = mechanic && await ServiceRequest.findOne({
    mechanic: mechanic._id,
    status: { $in: ACTIVE_STATUSES }
  }).select('_id');
  const io = req.app.get('io');
  if (io && active) {
    io.to(`service-${active._id}`).emit('location-updated', {
      mechanicId: mechanic._id,
      location: { lat: coords[0], lng: coords[1] },
      timestamp: new Date()
    });
  }

  res.json({ message: 'Location updated' });
}));

// @route   GET /api/mechanics/active-job
// @desc    The job this mechanic is currently doing, if any
// @access  Private (Mechanic only)
router.get('/active-job', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('_id');
  if (!mechanic) return res.status(404).json({ message: 'Mechanic profile not found' });
  const job = await ServiceRequest.findOne({ mechanic: mechanic._id, status: { $in: ACTIVE_STATUSES } })
    .populate('customer', 'name phone')
    .sort({ updatedAt: -1 });
  res.json({ job });
}));

module.exports = router;
