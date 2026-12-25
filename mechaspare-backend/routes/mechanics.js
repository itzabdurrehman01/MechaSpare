const express = require('express');
const push = require('../services/pushService');
const { say, firstName } = require('../utils/messages');
const { requirePhoneVerified } = require('../middleware/requirePhone');

const pkr = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const ServiceRequest = require('../models/ServiceRequest');
const { applyStatusChange, distanceKm, roughlyNear } = require('../utils/serviceLifecycle');
const storage = require('../services/storage');
const areaPrices = require('../services/areaPrices');
const rules = require('../utils/jobRules');
const wallet = require('../utils/wallet');
const selfie = require('../utils/selfie');
const { cantWork } = require('../utils/cantWork');
const { FOR_CUSTOMER } = require('../utils/ratingTags');
const { sendCsv, readPeriod, pkDate } = require('../utils/csv');
const { ACTIVE_STATUSES, jobSummary, formatOffer, hasActiveJob, canTake, whyNot, isForOther, stillOpen, openToAll, NEW_UNTIL, radiusOf, DISPATCH_RADIUS_KM } = require('../utils/jobDispatch');
const { offerEnds, isLive, secondsLeft, withdrawOffers, book } = require('../utils/offers');
// Customers and mechanics reach each other through in-app calls and chat, so
// their phone numbers aren't shared (MASK_PHONE_NUMBERS=false to share them).
const PHONE = process.env.MASK_PHONE_NUMBERS === 'false' ? ' phone' : '';

const router = express.Router();

// Mechanic profile validation
const SPECIALTIES = Mechanic.schema.path('specialties').options.type[0].enum;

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
    .withMessage('Maximum distance must be between 1 and 100 km'),
  body('vehicleTypes').optional().isArray({ max: 6 }),
  body('vehicleTypes.*').isIn(Mechanic.schema.path('vehicleTypes').options.enum).withMessage('Choose the vehicles you work on'),
  body('workshop.address').optional().isString().trim().isLength({ max: 200 }).withMessage('Address cannot exceed 200 characters'),
  body('workshop.coordinates').optional({ values: 'null' }).isArray({ min: 2, max: 2 }),
  body('workshop.coordinates.0').if(body('workshop.coordinates').isArray()).isFloat({ min: -90, max: 90 }),
  body('workshop.coordinates.1').if(body('workshop.coordinates').isArray()).isFloat({ min: -180, max: 180 })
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
  const allowed = ['specialties', 'experience', 'hourlyRate', 'minPrice', 'maxDistance', 'vehicle', 'documents', 'vehicleTypes'];
  // The licence was checked when they were approved, so it can't be changed here.
  if (req.body.licenseNumber !== undefined && !await Mechanic.exists({ user: req.user._id, licenseNumber: req.body.licenseNumber })) {
    return res.status(400).json({ message: 'Your licence was checked by our team. Contact support to change it.' });
  }
  const updateData = {};
  allowed.forEach((key) => {
    if (req.body[key] !== undefined) updateData[key] = req.body[key];
  });
  // Without a pin there's no workshop to come to.
  if (req.body.workshop) {
    const { address = '', coordinates } = req.body.workshop;
    updateData.workshop = coordinates ? { address, coordinates: coordinates.map(Number) } : {};
  }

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
    .optional()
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
  body('useHours').optional().isBoolean({ strict: true }),
  body('workingDays')
    .optional()
    .isArray({ min: 1, max: 7 })
    .withMessage('Choose at least one working day'),
  body('workingDays.*').isIn(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
], validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const { isAvailable, useHours, workingHours, workingDays } = req.body;

  if (isAvailable === true) {
    const me = await Mechanic.findOne({ user: req.user._id }).select('+selfies');
    const why = me?.verificationStatus === 'approved' ? await cantWork(me) : null;
    if (why) return res.status(403).json(why);
  }

  const updateData = {};
  if (typeof isAvailable === 'boolean') updateData['availability.isAvailable'] = isAvailable;
  if (typeof useHours === 'boolean') updateData['availability.useHours'] = useHours;
  if (workingHours?.start) updateData['availability.workingHours.start'] = workingHours.start;
  if (workingHours?.end) updateData['availability.workingHours.end'] = workingHours.end;
  if (workingDays) updateData['availability.workingDays'] = workingDays;

  const mechanic = await Mechanic.findOneAndUpdate(
    { user: req.user._id },
    updateData,
    { returnDocument: 'after', runValidators: true }
  );

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }
  if (isAvailable === false) await withdrawOffers(req.app.get('io'), mechanic._id);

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

const ALMOST_THERE_KM = 1;
const isReached = (km, chosen, job) => km <= radiusOf(job) && (km <= chosen || (job.searchKm || 0) > DISPATCH_RADIUS_KM || !!job.askFirst?.mechanic);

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
    ...stillOpen(),
    location: roughlyNear(mechanic.user.location.coordinates, Math.max(Number(maxDistance), 100)),
    skippedBy: { $ne: mechanic._id }
  }).sort({ createdAt: -1 }).populate('customer', 'name customerRating');

  // Calculate distance for each job
  const here = mechanic.user.location.coordinates;
  // Only what the search has reached so far, and further than they chose only if nobody closer answered.
  const shown = jobs.filter((job) => canTake(mechanic, job) && !isForOther(mechanic._id, job) && isReached(distanceKm(here, job.location.coordinates), Number(maxDistance), job));
  const records = await rules.customerRecords(shown.map((job) => job.customer));
  const jobsWithDistance = shown
    .map((job) => {
      const myBid = job.bids.find((b) => String(b.mechanic) === String(mechanic._id));
      return {
        ...jobSummary(job, here, records[String(job.customer?._id)]),
        farAway: distanceKm(here, job.location.coordinates) > Number(maxDistance),
        vehicleType: job.vehicle.make,
        customerName: job.customer?.name,
        customerRating: job.customer?.customerRating?.count ? { average: Math.round(job.customer.customerRating.average * 10) / 10, count: job.customer.customerRating.count } : null,
        myBid: myBid ? myBid.price : null,
        myCounter: isLive(myBid) ? myBid.counter || null : null,
        // 'expired': nobody answered in time, so they can offer again.
        myEta: isLive(myBid) ? myBid.eta || null : null,
        myBidStatus: !myBid || myBid.status === 'withdrawn' ? null : myBid.status === 'pending' && !isLive(myBid) ? 'expired' : myBid.status,
        myBidSeconds: isLive(myBid) ? secondsLeft(myBid) : null
      };
    })
    // A customer who declined this mechanic's offer doesn't see them again on that job.
    .filter((job) => job.myBidStatus !== 'rejected');

  res.json({ jobs: jobsWithDistance });
}));

// @route   POST /api/mechanics/jobs/:jobId/seen
// @desc    This mechanic has the request on their screen, so the customer knows someone is looking
// @access  Private (Mechanic only)
router.post('/jobs/:jobId/seen', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id, verificationStatus: 'approved', isActive: true }).select('_id');
  if (!mechanic) return res.json({ counted: false });
  const job = await ServiceRequest.findOneAndUpdate(
    { _id: req.params.jobId, status: 'pending', seenBy: { $ne: mechanic._id } }, { $addToSet: { seenBy: mechanic._id } }, { returnDocument: 'after' }
  ).select('+seenBy customer');
  const io = req.app.get('io');
  if (job && io) io.to(`user-${job.customer}`).emit('request-seen', { serviceRequestId: job._id, seen: job.seenBy.length });
  res.json({ counted: !!job });
}));

// @route   POST /api/mechanics/jobs/:jobId/skip
// @desc    Don't show this request to me again; an offer on it is taken back. No penalty.
// @access  Private (Mechanic only)
router.post('/jobs/:jobId/skip', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('_id');
  if (!mechanic) return res.status(404).json({ message: 'Mechanic profile not found' });
  const job = await ServiceRequest.findOneAndUpdate({ _id: req.params.jobId, status: 'pending' }, { $addToSet: { skippedBy: mechanic._id } });
  if (job) {
    const mine = { _id: job._id, status: 'pending', bids: { $elemMatch: { mechanic: mechanic._id, status: 'pending' } } };
    const { modifiedCount } = await ServiceRequest.updateOne(mine, { $set: { 'bids.$.status': 'withdrawn' } });
    const io = req.app.get('io');
    if (io && modifiedCount) io.to(`user-${job.customer}`).emit('offer-withdrawn', { serviceRequestId: job._id, mechanicId: mechanic._id });
    // The customer asked for them first, so now everybody else gets the chance.
    if (job.askFirst?.mechanic && !job.askFirst.opened && String(job.askFirst.mechanic) === String(mechanic._id)) await openToAll(io, job);
  }
  res.json({ message: 'Request skipped' });
}));

// @route   POST /api/mechanics/jobs/:jobId/bid
// @desc    Mechanic bids on a pending job (Accept or Counter)
// @access  Private (Mechanic only)
router.post('/jobs/:jobId/bid', [
  body('amount')
    .isFloat({ min: 0 })
    .withMessage('Amount must be a positive number'),
  body('eta').optional({ values: 'null' }).isInt({ min: 1, max: 600 }).withMessage('Say in how many minutes you can be there').toInt()
], validate, verifyToken, authorize('mechanic'), requirePhoneVerified, asyncHandler(async (req, res) => {
  const { amount } = req.body;
  const eta = req.body.eta || undefined;
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('+selfies');

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }
  if (mechanic.verificationStatus !== 'approved' || !mechanic.isActive) {
    return res.status(403).json({ message: 'Your profile must be approved by an admin before you can bid' });
  }
  if (Number(amount) < 100) {
    return res.status(400).json({ message: 'Offers start at PKR 100' });
  }
  const why = await cantWork(mechanic);
  if (why) return res.status(403).json(why);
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

  const unfit = whyNot(mechanic, job);
  if (unfit) return res.status(403).json({ message: unfit });
  if (isForOther(mechanic._id, job)) return res.status(404).json({ message: 'Job not found or no longer available' });

  const bookNow = async (price, tooLate, only) => {
    const taken = await book(req.app.get('io'), job, mechanic._id, price, only);
    if (!taken) return res.status(409).json({ message: tooLate });
    push.toUser(job.customer, {
      title: say('Your mechanic is booked'), body: say('{name} took the job for {price}. Watch them come to you on the map.', { name: firstName(req.user.name, 'Your mechanic'), price: pkr(price) }),
      url: `/track/${job._id}`, tag: `offers-${job._id}`
    });
    return res.json({ message: 'The job is yours', booked: true, job: taken });
  };

  // A set price: the first mechanic to take it is booked straight away.
  if (job.fixedJob) {
    const price = job.pricing.customerOffer;
    if (Number(amount) !== price) return res.status(400).json({ message: `This job has a set price of ${pkr(price)}` });
    return bookNow(price, 'Another mechanic just took this job');
  }

  const mine = job.bids.find((b) => String(b.mechanic) === String(mechanic._id));
  if (mine?.status === 'rejected') return res.status(409).json({ message: 'The customer declined your offer on this job' });
  // Taking the price the customer sent to this mechanic: both agree, so it's booked.
  if (isLive(mine) && mine.counter && Number(amount) === mine.counter) {
    return bookNow(mine.counter, 'This request is no longer open', { bids: { $elemMatch: { _id: mine._id, status: 'pending', counter: mine.counter } } });
  }
  // The customer asked for whoever agrees to their price first.
  if (job.autoAccept && Number(amount) === job.pricing.customerOffer) {
    return bookNow(job.pricing.customerOffer, 'Another mechanic just took this job', { autoAccept: true, 'pricing.customerOffer': job.pricing.customerOffer });
  }

  // Every other offer waits for the customer to choose (they may get several).
  const price = Math.round(Number(amount));
  const refused = price === job.pricing.customerOffer ? null : areaPrices.outside(job.pricing.range, price);
  if (refused) return res.status(400).json({ message: refused });
  if (price < job.pricing.customerOffer) return res.status(400).json({ message: `The customer already offers ${pkr(job.pricing.customerOffer)}. Your price can’t be lower.` });
  const ends = await offerEnds(job);
  if (mine) {
    const existing = mine;
    existing.expiresAt = ends;
    existing.eta = eta;
    existing.price = price;
    existing.counter = undefined; // a new price answers the customer's
    existing.status = 'pending';
    existing.createdAt = new Date();
  } else {
    job.bids.push({ mechanic: mechanic._id, price, status: 'pending', createdAt: new Date(), expiresAt: ends, eta });
  }
  try {
    await job.save();
  } catch (err) {
    // Two offers at the same moment: the other one was saved first.
    if (err.name !== 'VersionError') throw err;
    return res.status(409).json({ message: 'This request has just changed. Send your price again.' });
  }

  const saved = job.bids.find((b) => String(b.mechanic) === String(mechanic._id));
  await mechanic.populate('user', 'name avatar location');
  const offer = formatOffer({ ...saved.toObject(), mechanic }, job);

  const io = req.app.get('io');
  if (io) {
    io.to(`user-${job.customer}`).emit('new-offer', { serviceRequestId: job._id, offer });
    io.to(`service-${job._id}`).emit('new-offer', { serviceRequestId: job._id, offer });
  }
  push.toUser(job.customer, {
    title: say('New offer: {price}', { price: pkr(price) }),
    body: say(offer.eta ? '{name} can be with you in about {min} min. Open MechaSpare to accept.' : '{name} can be with you soon. Open MechaSpare to accept.', { name: offer.mechanic.name, min: offer.eta }),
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
  job.acceptedAt = new Date();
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

// @route   POST /api/mechanics/jobs/:jobId/agree-change
// @desc    The customer changed the place or the problem after booking, and the mechanic still wants the job
// @access  Private (Mechanic only)
router.post('/jobs/:jobId/agree-change', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('_id');
  // `at` is the change they were looking at, in case there was another one since.
  const job = mechanic && await ServiceRequest.findOneAndUpdate(
    { _id: req.params.jobId, mechanic: mechanic._id, 'change.at': new Date(req.body?.at || 0) }, { $unset: { change: 1 } }, { returnDocument: 'after' }
  );
  if (!job) return res.status(409).json({ message: 'The job changed again. Look at it first.' });
  const io = req.app.get('io');
  if (io) io.to(`user-${job.customer}`).emit('service-status-updated', { serviceRequestId: job._id, status: job.status, timestamp: new Date() });
  push.toUser(job.customer, { title: say('Your mechanic agreed to the change'), body: say('{name} is still coming.', { name: firstName(req.user.name, 'Your mechanic') }), url: `/track/${job._id}`, tag: `job-${job._id}` });
  return res.json({ job });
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
    title: say('Counter-offer: {price}', { price: pkr(req.body.amount) }),
    body: say('{name} offered a different price for your job.', { name: req.user.name || say('A mechanic') }),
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

  const { status, notes, finalPrice, code } = req.body;

  // Enforces the step order and credits earnings once, on completion.
  const error = await applyStatusChange(job, status, { finalPrice, notes, code });
  if (error) {
    return res.status(400).json({ message: error });
  }
  await job.save();

  const io = req.app.get('io');
  if (io) {
    io.to(`user-${job.customer}`).emit('service-status-updated', { serviceRequestId: job._id, status, timestamp: new Date() });
  }
  const name = firstName(req.user.name, 'Your mechanic');
  const statusNote = {
    on_the_way: { title: say('{name} is on the way', { name }), body: say('Watch them come to you on the map.') },
    arrived: { title: say('{name} has arrived', { name }), body: status === 'arrived' ? say('Give them your start code: {code}.', { code: await rules.startCodeOf(job._id) }) : '' },
    in_progress: { title: say('Work has started'), body: say('{name} is working on your car.', { name }) },
    completed: { title: say('Job done'), body: job.pricing?.finalPrice > 0 ? say('Pay {price} to finish, then rate {name}.', { price: pkr(job.pricing.finalPrice), name }) : say('There is nothing to pay.') },
    cancelled: { title: say('Your job was cancelled'), body: say("{name} can't make it. Request again to get new offers.", { name }) }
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
        totalEarnings: { $sum: { $add: [{ $ifNull: ['$pricing.finalPrice', 0] }, { $ifNull: ['$payment.tip', 0] }] } },
        count: { $sum: 1 }
      }
    }
  ]);

  res.json({
    stats: await require('../utils/mechanicStats').myStats(mechanic._id),
    selfie: await selfie.stateOf(mechanic),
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
      tags: r.tags || [],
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
  }).select('_id status customer location nearAt');
  const io = req.app.get('io');
  if (io && active) {
    // Only the customer: the job's room can also hold mechanics whose offer wasn't chosen.
    io.to(`user-${active.customer}`).emit('location-updated', {
      serviceId: active._id,
      mechanicId: mechanic._id,
      location: { lat: coords[0], lng: coords[1] },
      timestamp: new Date()
    });
  }

  const driving = active?.status === 'on_the_way';
  const km = driving ? distanceKm(coords, active.location.coordinates) : null;
  if (driving && !active.nearAt && km <= ALMOST_THERE_KM) {
    // Two positions can arrive together; only one sends the alert.
    const first = await ServiceRequest.updateOne({ _id: active._id, status: 'on_the_way', nearAt: null }, { $set: { nearAt: new Date() } });
    if (first.modifiedCount) {
      push.toUser(active.customer, {
        title: say('{name} is almost there', { name: firstName(req.user.name, 'Your mechanic') }),
        body: say('Less than 1 km away. Please wait next to your car.'),
        url: `/track/${active._id}`,
        tag: `job-${active._id}`
      });
    }
  }

  // The app stops sharing by itself once this is false.
  res.json({ message: 'Location updated', driving });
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
  const { from, to, error } = readPeriod(req.query);
  if (error) return res.status(400).json({ message: error });

  const jobs = await ServiceRequest.find({ mechanic: mechanic._id, status: 'completed', updatedAt: { $gte: from, $lte: to } })
    .select('issue vehicle pricing payment extras updatedAt completionTime customer location')
    .populate('customer', 'name').sort({ updatedAt: 1 }).lean();
  const commissionRate = Number((await require('../models/Settings').current()).commissionPercent || 0) / 100;
  const rows = jobs.map((j) => {
    // Without a cancellation fee collected for another mechanic. Our fee is on the work, not on parts.
    const paid = j.payment?.amount ?? j.pricing?.finalPrice ?? 0;
    const price = paid - wallet.feesIn(j);
    const fee = Math.round(wallet.labourOf(j, paid) * commissionRate);
    const tip = j.payment?.tip || 0;
    return {
      date: pkDate(j.completionTime || j.updatedAt),
      job: j.issue,
      car: [j.vehicle?.make, j.vehicle?.model].filter(Boolean).join(' '),
      customer: (j.customer?.name || '').split(' ')[0],
      area: j.location?.address || '',
      price,
      fee,
      tip,
      earned: price - fee + tip,
      paid: j.payment?.status === 'paid' ? (j.payment.method === 'cash' ? 'cash' : 'online') : 'unpaid'
    };
  });
  const totals = rows.reduce((t, r) => ({ jobs: t.jobs + 1, price: t.price + r.price, fee: t.fee + r.fee, tip: t.tip + r.tip, earned: t.earned + r.earned }), { jobs: 0, price: 0, fee: 0, tip: 0, earned: 0 });

  if (req.query.format === 'csv') {
    return sendCsv(res, `mechaspare-statement-${pkDate(from)}-to-${pkDate(to)}.csv`, [
      ['MechaSpare statement', mechanic.user?.name, `${pkDate(from)} to ${pkDate(to)}`],
      [],
      ['Date', 'Job', 'Car', 'Customer', 'Area', 'Price (PKR)', 'MechaSpare fee (PKR)', 'Tip (PKR)', 'You earned (PKR)', 'Paid'],
      ...rows.map((r) => [r.date, r.job, r.car, r.customer, r.area, r.price, r.fee, r.tip, r.earned, r.paid]),
      [],
      ['Total', `${totals.jobs} jobs`, '', '', '', totals.price, totals.fee, totals.tip, totals.earned, '']
    ]);
  }
  return res.json({ from, to, rows, totals });
}));

// @route   POST /api/mechanics/jobs/:jobId/rate-customer  { rating 1-5, comment }
router.post('/jobs/:jobId/rate-customer', verifyToken, authorize('mechanic'), [
  body('rating').isInt({ min: 1, max: 5 }),
  body('comment').optional().trim().isLength({ max: 300 }),
  body('tags').optional().isArray({ max: 5 }), body('tags.*').isIn(FOR_CUSTOMER)
], validate, asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('_id');
  const job = await ServiceRequest.findOne({ _id: req.params.jobId, mechanic: mechanic?._id, status: 'completed' });
  if (!job) return res.status(404).json({ message: 'Finished job not found' });
  if (job.rating?.mechanicRating) return res.status(400).json({ message: 'You already rated this customer' });
  job.rating = { ...(job.rating?.toObject?.() || job.rating || {}), mechanicRating: Number(req.body.rating), mechanicComment: req.body.comment, mechanicTags: req.body.tags?.length ? [...new Set(req.body.tags)] : undefined };
  await job.save();
  // Recalculate the customer's average from their last 100 rated jobs.
  const agg = await ServiceRequest.aggregate([
    { $match: { customer: job.customer, 'rating.mechanicRating': { $gte: 1 } } },
    { $sort: { createdAt: -1 } }, { $limit: 100 },
    { $group: { _id: null, average: { $avg: '$rating.mechanicRating' }, count: { $sum: 1 } } }
  ]);
  await User.updateOne({ _id: job.customer }, { $set: { customerRating: { average: agg[0]?.average || 0, count: agg[0]?.count || 0 } } });
  res.json({ message: 'Thanks for rating your customer' });
}));

// @route   PUT /api/mechanics/jobs/:jobId/photos  { before: [url], after: [url] }
// @desc    Photos of the car before and after the work
const PHOTO_HOURS = 24; // how long after finishing photos can still be added
const jobPhotos = (field) => [
  body(field).optional().isArray({ max: 4 }).withMessage('Add up to 4 photos of each'),
  body(`${field}.*`).custom((v, { req }) => storage.isOurPublicUrl(v, 'jobs', req.user._id)).withMessage('Upload photos through MechaSpare')
];
router.put('/jobs/:jobId([0-9a-fA-F]{24})/photos', verifyToken, authorize('mechanic'), [...jobPhotos('before'), ...jobPhotos('after')], validate, asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('_id');
  const job = await ServiceRequest.findOne({ _id: req.params.jobId, mechanic: mechanic?._id });
  if (!job) return res.status(404).json({ message: 'Job not found' });
  const done = job.status === 'completed';
  if (!['arrived', 'in_progress', 'completed'].includes(job.status) || (done && Date.now() - (job.completionTime || job.updatedAt) > PHOTO_HOURS * 3600_000)) {
    return res.status(400).json({ message: done ? 'Photos can be added for a day after the job' : 'Add photos once you’re at the car' });
  }
  for (const when of ['before', 'after']) {
    const next = req.body[when];
    if (!next) continue;
    if (when === 'after' && job.status === 'arrived') return res.status(400).json({ message: 'Start the work first, then add the after photos' });
    // Once the job is done the photos are a record, so they can only be added to.
    if (done && (when === 'before' || job.photos.after.some((u) => !next.includes(u)))) return res.status(400).json({ message: 'Photos can’t be removed after the job is done' });
    const removed = job.photos[when].filter((u) => !next.includes(u));
    job.photos[when] = next;
    removed.forEach((u) => storage.removeUrl(u));
  }
  await job.save();
  const io = req.app.get('io');
  if (io) io.to(`user-${job.customer}`).emit('service-status-updated', { serviceRequestId: job._id, status: job.status, timestamp: new Date() });
  return res.json({ photos: job.photos });
}));

// ---------- Photos of past work ----------
const PORTFOLIO_MAX = 8;

// @route   POST /api/mechanics/portfolio  { url, caption }
router.post('/portfolio', verifyToken, authorize('mechanic'), [
  body('url').custom((v, { req }) => storage.isOurPublicUrl(v, 'work', req.user._id)).withMessage('Upload photos through MechaSpare'),
  body('caption').optional().isString().trim().isLength({ max: 80 }).withMessage('Keep the description under 80 characters')
], validate, asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOneAndUpdate(
    { user: req.user._id, [`portfolio.${PORTFOLIO_MAX - 1}`]: { $exists: false } },
    { $push: { portfolio: { url: req.body.url, caption: req.body.caption } } },
    { returnDocument: 'after' }
  );
  if (!mechanic) return res.status(400).json({ message: `You can show ${PORTFOLIO_MAX} photos. Remove one first.` });
  return res.status(201).json({ portfolio: mechanic.portfolio });
}));

// @route   DELETE /api/mechanics/portfolio/:photoId
router.delete('/portfolio/:photoId([0-9a-fA-F]{24})', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const before = await Mechanic.findOneAndUpdate({ user: req.user._id }, { $pull: { portfolio: { _id: req.params.photoId } } }, { returnDocument: 'before' });
  const photo = before?.portfolio.id(req.params.photoId);
  if (photo) storage.removeUrl(photo.url);
  return res.json({ portfolio: (before?.portfolio || []).filter((p) => String(p._id) !== req.params.photoId) });
}));

/** What customers picked most often: [{ tag, count }]. */
const topTags = (reviews = []) => {
  const counts = {};
  reviews.slice(-100).forEach((r) => (r.tags || []).forEach((tag) => { counts[tag] = (counts[tag] || 0) + 1; }));
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([tag, count]) => ({ tag, count }));
};

// @route   GET /api/mechanics/:id/public
// @desc    What a customer sees before choosing someone: their work and reviews, no contact details
router.get('/:id([0-9a-fA-F]{24})/public', verifyToken, asyncHandler(async (req, res) => {
  const m = await Mechanic.findOne({ _id: req.params.id, verificationStatus: 'approved' })
    .select('user specialties experience rating completedJobs portfolio reviews workshop vehicleTypes createdAt').populate('user', 'name avatar').populate('reviews.user', 'name').lean();
  if (!m?.user) return res.status(404).json({ message: 'Mechanic not found' });
  return res.json({
    mechanic: {
      _id: m._id,
      name: m.user.name,
      avatar: m.user.avatar,
      verified: true,
      since: m.createdAt,
      workshop: m.workshop?.address || '',
      vehicleTypes: m.vehicleTypes || [],
      isNew: (m.rating?.count || 0) < NEW_UNTIL,
      tags: topTags(m.reviews),
      completion: Math.round((await require('../utils/mechanicStats').statsOf([m._id]))[String(m._id)].completion * 100),
      specialties: m.specialties || [],
      experience: m.experience,
      completedJobs: m.completedJobs || 0,
      rating: { average: Math.round((m.rating?.average || 0) * 10) / 10, count: m.rating?.count || 0 },
      portfolio: (m.portfolio || []).map(({ _id, url, caption }) => ({ _id, url, caption })).reverse(),
      reviews: (m.reviews || []).filter((r) => r.comment).sort((a, b) => b.createdAt - a.createdAt).slice(0, 5)
        .map((r) => ({ _id: r._id, name: (r.user?.name || 'Customer').split(' ')[0], rating: r.rating, comment: r.comment, tags: r.tags || [], at: r.createdAt }))
    }
  });
}));

// @route   GET /api/mechanics/demand?days=14
// @desc    Where and when requests came from recently, for the demand map
router.get('/demand', verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const days = Math.min(30, Math.max(1, Number(req.query.days) || 14));
  const mechanic = await Mechanic.findOne({ user: req.user._id }).populate('user', 'location');
  const center = mechanic?.user?.location?.coordinates;
  if (!Array.isArray(center)) return res.status(404).json({ message: 'Set your location first' });
  const since = new Date(Date.now() - days * 86400_000);
  const jobs = (await ServiceRequest.find({ createdAt: { $gte: since }, location: roughlyNear(center, 40) }).select('location.coordinates createdAt').lean())
    .filter((j) => distanceKm(j.location.coordinates, center) <= 40);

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
