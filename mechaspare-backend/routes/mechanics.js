const express = require('express');
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const ServiceRequest = require('../models/ServiceRequest');

const router = express.Router();

// Mechanic profile validation
const mechanicProfileValidation = [
  body('licenseNumber')
    .trim()
    .isLength({ min: 5, max: 20 })
    .withMessage('License number must be between 5 and 20 characters'),
  body('specialties')
    .isArray({ min: 1 })
    .withMessage('At least one specialty is required'),
  body('specialties.*')
    .isIn(['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'AC', 'General'])
    .withMessage('Invalid specialty'),
  body('experience')
    .isInt({ min: 0, max: 50 })
    .withMessage('Experience must be between 0 and 50 years'),
  body('hourlyRate')
    .isFloat({ min: 0 })
    .withMessage('Hourly rate must be a positive number'),
  body('minPrice')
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
  const updateData = { ...req.body };
  
  const mechanic = await Mechanic.findOneAndUpdate(
    { user: req.user._id },
    updateData,
    { new: true, runValidators: true }
  );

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
        $maxDistance: maxDistance * 1000 // meters
      }
    }
  }).populate('customer', 'name phone location');

  // Calculate distance for each job
  const jobsWithDistance = jobs.map(job => {
    const distance = calculateDistance(
      mechanic.user.location.coordinates,
      job.location.coordinates
    );
    
    return {
      _id: job._id,
      issue: job.vehicle.issue || 'General Service', // Fallback
      vehicleType: job.vehicle.type,
      location: job.location.address || 'Unknown Location', // Fallback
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
  await job.populate('customer', 'name phone location');

  res.json({
    message: amount <= job.pricing.customerOffer ? 'Job accepted successfully' : 'Counter offer sent successfully',
    job
  });
}));

// Helper function to calculate distance (Haversine formula approximation or simple geometric for small distances)
// Ideally this should be in a utility file, but for now putting it here or relying on what's available.
// Since we used $near, we technically trust Mongo, but we need to return the distance value.
// Mongo's geoNear aggregation gives distance, but find() with $near doesn't return it directly in the doc.
// So we calculate it manually for display.
function calculateDistance(coords1, coords2) {
  const [lon1, lat1] = coords1;
  const [lon2, lat2] = coords2;
  const R = 6371; // Radius of the earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * 
    Math.sin(dLon/2) * Math.sin(dLon/2); 
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)); 
  const d = R * c; // Distance in km
  return d;
}

function deg2rad(deg) {
  return deg * (Math.PI/180);
}

// @route   GET /api/mechanics/reviews
// @desc    Get mechanic reviews
// @access  Private (Mechanic)
router.get('/reviews', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id });
  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  const reviews = await ServiceRequest.find({
    mechanic: mechanic._id,
    status: 'completed',
    'review.rating': { $exists: true }
  })
  .select('review customer createdAt')
  .populate('customer', 'name')
  .sort({ createdAt: -1 });

  // Calculate stats
  const totalReviews = reviews.length;
  const averageRating = totalReviews > 0
    ? (reviews.reduce((acc, curr) => acc + curr.review.rating, 0) / totalReviews).toFixed(1)
    : 0;

  res.json({
    reviews: reviews.map(r => ({
      _id: r._id,
      customerName: r.customer?.name || 'Unknown Customer',
      rating: r.review.rating,
      comment: r.review.comment,
      date: r.createdAt
    })),
    stats: {
      totalReviews,
      averageRating
    }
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

  job.status = 'accepted';
  job.pricing.finalPrice = req.body.finalPrice;
  job.pricing.mechanicPrice = req.body.finalPrice;
  await job.save();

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

  job.pricing.mechanicPrice = req.body.amount;
  // We don't change status to accepted, but maybe we should mark it as 'negotiating' or keep it 'assigned'
  // and let the customer accept. For now, we'll keep it 'assigned'.
  
  await job.save();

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
  
  // Update status and timestamps
  job.status = status;
  if (notes) job.notes = notes;
  if (finalPrice !== undefined) {
    job.pricing.finalPrice = finalPrice;
    job.pricing.mechanicPrice = finalPrice; // Sync them? Usually yes if final.
  }
  
  if (status === 'arrived' && !job.actualArrival) {
    job.actualArrival = new Date();
  }
  
  if (status === 'completed') {
    job.completionTime = new Date();
    if (job.actualArrival) {
      job.duration = Math.round((job.completionTime - job.actualArrival) / (1000 * 60)); // minutes
    }
    
    // Update mechanic stats
    mechanic.totalJobs += 1;
    mechanic.completedJobs += 1;
    if (job.pricing.finalPrice) {
      mechanic.earnings.total += job.pricing.finalPrice;
      mechanic.earnings.pending += job.pricing.finalPrice;
    }
    await mechanic.save();
  }

  await job.save();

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

  res.json({
    reviews: mechanic.reviews,
    rating: mechanic.rating
  });
}));

module.exports = router;
