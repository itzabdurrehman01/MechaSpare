const express = require('express');
const push = require('../services/pushService');
const { requirePhoneVerified } = require('../middleware/requirePhone');

const pkr = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const ServiceRequest = require('../models/ServiceRequest');
const { applyStatusChange, distanceKm } = require('../utils/serviceLifecycle');
const { REQUEST_TTL_MS, ACTIVE_STATUSES, jobSummary, formatOffer, hasActiveJob } = require('../utils/jobDispatch');
// Customers and mechanics reach each other through in-app calls and chat, so
// their phone numbers aren't shared (MASK_PHONE_NUMBERS=false to share them).
const PHONE = process.env.MASK_PHONE_NUMBERS === 'false' ? ' phone' : '';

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
  const allowed = ['specialties', 'experience', 'hourlyRate', 'minPrice', 'maxDistance', 'vehicle', 'documents'];
  // The licence was checked when they were approved, so it can't be changed here.
  if (req.body.licenseNumber !== undefined && !await Mechanic.exists({ user: req.user._id, licenseNumber: req.body.licenseNumber })) {
    return res.status(400).json({ message: 'Your licence was checked by our team. Contact support to change it.' });
  }
  const updateData = {};
  allowed.forEach((key) => {
    if (req.body[key] !== undefined) updateData[key] = req.body[key];
  });

  const mechanic = await Mechanic.findOneAndUpdate(
    { user: req.user._id },
    updateData,
    { returnDocument: 'after', runValidators: true }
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
    { returnDocument: 'after', runValidators: true }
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
    { returnDocument: 'after' }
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
    // Fresh "now" requests, and bookings for later that haven't happened yet.
    $or: [
      { createdAt: { $gte: new Date(Date.now() - REQUEST_TTL_MS) } },
      { isScheduled: true, scheduleDate: { $gte: new Date() } }
    ],
    location: {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: mechanic.user.location.coordinates
        },
        $maxDistance: Number(maxDistance) * 1000 // meters
      }
    }
  }).populate('customer', 'name customerRating');

  // Calculate distance for each job
  const jobsWithDistance = jobs
    .map((job) => {
      const myBid = job.bids.find((b) => String(b.mechanic) === String(mechanic._id));
      return {
        ...jobSummary(job, mechanic.user.location.coordinates),
        vehicleType: job.vehicle.make,
        customerName: job.customer?.name,
        customerRating: job.customer?.customerRating?.count ? { average: Math.round(job.customer.customerRating.average * 10) / 10, count: job.customer.customerRating.count } : null,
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
], validate, verifyToken, authorize('mechanic'), requirePhoneVerified, asyncHandler(async (req, res) => {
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
    .populate('customer', `name${PHONE} location`)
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
  }).populate('customer', `name${PHONE} location`);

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
], validate, verifyToken, authorize('mechanic'), requirePhoneVerified, asyncHandler(async (req, res) => {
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
    payout: await require('../utils/payouts').balanceFor(mechanic._id),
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
    .populate('customer', `name${PHONE}`)
    .sort({ updatedAt: -1 });
  res.json({ job });
}));

// @route   GET /api/mechanics/statement?from=YYYY-MM-DD&to=YYYY-MM-DD&format=csv|json
// @desc    Finished jobs and earnings for a period (CSV for accounts / tax)
router.get('/statement', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).populate('user', 'name');
  if (!mechanic) return res.status(404).json({ message: 'Mechanic profile not found' });
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00+05:00`) : new Date(Date.now() - 30 * 86400_000);
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59+05:00`) : new Date();
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return res.status(400).json({ message: 'Pick a valid date range' });
  if (to - from > 366 * 86400_000) return res.status(400).json({ message: 'Pick at most one year' });

  const jobs = await ServiceRequest.find({ mechanic: mechanic._id, status: 'completed', updatedAt: { $gte: from, $lte: to } })
    .select('issue vehicle pricing payment updatedAt completionTime customer location')
    .populate('customer', 'name').sort({ updatedAt: 1 }).lean();
  const commissionRate = Number((await require('../models/Settings').current()).commissionPercent || 0) / 100;
  const rows = jobs.map((j) => {
    const price = j.payment?.amount ?? j.pricing?.finalPrice ?? 0;
    const fee = Math.round(price * commissionRate);
    return {
      date: (j.completionTime || j.updatedAt).toISOString().slice(0, 10),
      job: j.issue,
      car: [j.vehicle?.make, j.vehicle?.model].filter(Boolean).join(' '),
      customer: (j.customer?.name || '').split(' ')[0],
      area: j.location?.address || '',
      price,
      fee,
      earned: price - fee,
      paid: j.payment?.status === 'paid' ? (j.payment.method === 'cash' ? 'cash' : 'online') : 'unpaid'
    };
  });
  const totals = rows.reduce((t, r) => ({ jobs: t.jobs + 1, price: t.price + r.price, fee: t.fee + r.fee, earned: t.earned + r.earned }), { jobs: 0, price: 0, fee: 0, earned: 0 });

  if (req.query.format === 'csv') {
    const esc = (v) => {
      const str = String(v ?? '');
      // Stop spreadsheet formula injection, then quote.
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = [
      ['MechaSpare statement', mechanic.user?.name, `${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)}`].map(esc).join(','),
      '',
      ['Date', 'Job', 'Car', 'Customer', 'Area', 'Price (PKR)', 'MechaSpare fee (PKR)', 'You earned (PKR)', 'Paid'].map(esc).join(','),
      ...rows.map((r) => [r.date, r.job, r.car, r.customer, r.area, r.price, r.fee, r.earned, r.paid].map(esc).join(',')),
      '',
      ['Total', `${totals.jobs} jobs`, '', '', '', totals.price, totals.fee, totals.earned, ''].map(esc).join(',')
    ];
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="mechaspare-statement-${from.toISOString().slice(0, 10)}-to-${to.toISOString().slice(0, 10)}.csv"` });
    return res.send(`\uFEFF${lines.join('\r\n')}\r\n`);
  }
  return res.json({ from, to, rows, totals });
}));

// @route   POST /api/mechanics/jobs/:jobId/rate-customer  { rating 1-5, comment }
router.post('/jobs/:jobId/rate-customer', verifyToken, authorize('mechanic'), [
  body('rating').isInt({ min: 1, max: 5 }),
  body('comment').optional().trim().isLength({ max: 300 })
], validate, asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('_id');
  const job = await ServiceRequest.findOne({ _id: req.params.jobId, mechanic: mechanic?._id, status: 'completed' });
  if (!job) return res.status(404).json({ message: 'Finished job not found' });
  if (job.rating?.mechanicRating) return res.status(400).json({ message: 'You already rated this customer' });
  job.rating = { ...(job.rating?.toObject?.() || job.rating || {}), mechanicRating: Number(req.body.rating), mechanicComment: req.body.comment };
  await job.save();
  // Recalculate the customer's average from every rating they've had.
  const agg = await ServiceRequest.aggregate([
    { $match: { customer: job.customer, 'rating.mechanicRating': { $gte: 1 } } },
    { $group: { _id: null, average: { $avg: '$rating.mechanicRating' }, count: { $sum: 1 } } }
  ]);
  await User.updateOne({ _id: job.customer }, { $set: { customerRating: { average: agg[0]?.average || 0, count: agg[0]?.count || 0 } } });
  res.json({ message: 'Thanks for rating your customer' });
}));

// @route   GET /api/mechanics/demand?days=14
// @desc    Where and when requests came from recently, for the demand map
router.get('/demand', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const days = Math.min(30, Math.max(1, Number(req.query.days) || 14));
  const mechanic = await Mechanic.findOne({ user: req.user._id }).populate('user', 'location');
  const center = mechanic?.user?.location?.coordinates;
  if (!Array.isArray(center)) return res.status(404).json({ message: 'Set your location first' });
  const since = new Date(Date.now() - days * 86400_000);
  const jobs = await ServiceRequest.find({
    createdAt: { $gte: since },
    location: { $geoWithin: { $centerSphere: [center, 40 / 6378.1] } } // 40 km
  }).select('location.coordinates createdAt').lean();

  // ~1 km cells; only counts, never individual addresses.
  const cells = new Map();
  const hours = Array(24).fill(0);
  jobs.forEach((j) => {
    const [lat, lng] = j.location.coordinates;
    const key = `${(Math.round(lat * 100) / 100).toFixed(2)},${(Math.round(lng * 100) / 100).toFixed(2)}`;
    cells.set(key, (cells.get(key) || 0) + 1);
    const pkHour = (new Date(j.createdAt).getUTCHours() + 5) % 24;
    hours[pkHour] += 1;
  });
  res.json({
    days,
    total: jobs.length,
    cells: [...cells.entries()].map(([k, count]) => ({ position: k.split(',').map(Number), count })).sort((a, b) => b.count - a.count).slice(0, 200),
    hours
  });
}));

module.exports = router;
