const express = require('express');
const push = require('../services/pushService');
const { say, sayIssue } = require('../utils/messages');
const { requirePhoneVerified } = require('../middleware/requirePhone');

const pkr = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;
const { body } = require('express-validator');
const { verifyToken, authorize, optionalAuth } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const ServiceRequest = require('../models/ServiceRequest');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
// Customers and mechanics reach each other through in-app calls and chat, so
// their phone numbers aren't shared (MASK_PHONE_NUMBERS=false to share them).
const PHONE = process.env.MASK_PHONE_NUMBERS === 'false' ? ' phone' : '';
const {
  getServiceAccess,
  findMechanicIdForUser,
  applyStatusChange,
  distanceKm,
  roughlyNear
} = require('../utils/serviceLifecycle');
const {
  broadcastJob,
  notifyBidders,
  formatOffer,
  markBest,
  worksAt,
  widenSearch,
  shouldWiden,
  radiusOf,
  hasActiveJob,
  isOver,
  closeOver,
  whyNot,
  endsAt,
  askFirstOver,
  openToAll,
  findNearbyMechanics,
  RINGS_KM,
  ACTIVE_STATUSES
} = require('../utils/jobDispatch');

const { FIXED_JOBS, priceList } = require('../utils/fixedJobs');
const areaPrices = require('../services/areaPrices');
const ChatMessage = require('../models/ChatMessage');
const { suggest } = require('../services/suggestedPrice');
const wallet = require('../utils/wallet');
const Settings = require('../models/Settings');
const { FOR_MECHANIC } = require('../utils/ratingTags');
const { offerEnds, requestEnds, cancelOffers, isLive, secondsLeft, book } = require('../utils/offers');
const rules = require('../utils/jobRules');

const router = express.Router();

const VEHICLE_TYPES = ServiceRequest.schema.path('vehicle.type').enumValues;
const FUELS = ServiceRequest.schema.path('vehicle.fuel').enumValues;
const PLACES = ServiceRequest.schema.path('place').enumValues;
const ourFile = (folder) => (v) => require('../services/storage').isOurPublicUrl(v, folder);
const ASK_FIRST_FOR = 2 * 60_000; // how long the mechanic someone books again has to answer
const ASK_FIRST_FOR_BOOKING = 60 * 60_000;

// Service request validation
const serviceRequestValidation = [
  body('serviceType')
    .isIn(['emergency', 'maintenance', 'repair', 'diagnostic', 'tow'])
    .withMessage('Invalid service type'),
  body('vehicle.make')
    .trim()
    .notEmpty()
    .withMessage('Vehicle make is required'),
  body('vehicle.model')
    .trim()
    .notEmpty()
    .withMessage('Vehicle model is required'),
  body('vehicle.year')
    .isInt({ min: 1900, max: new Date().getFullYear() + 1 })
    .withMessage('Invalid vehicle year'),
  body('issue')
    .trim()
    .isLength({ min: 10, max: 500 })
    .withMessage('Issue description must be between 10 and 500 characters'),
  body('location.coordinates')
    .isArray({ min: 2, max: 2 })
    .withMessage('Coordinates must be an array of 2 numbers [lat, lng]'),
  body('location.coordinates.*')
    .isNumeric()
    .withMessage('Coordinates must be numbers'),
  body('pricing.customerOffer')
    .isFloat({ min: 0 })
    .withMessage('Customer offer must be a positive number'),
  body('scheduleDate').optional({ values: 'falsy' }).isISO8601().withMessage('Pick a valid date and time')
    .custom((v) => {
      const t = new Date(v).getTime();
      if (t < Date.now() + 25 * 60_000) throw new Error('Book at least 30 minutes ahead, or ask for help now');
      if (t > Date.now() + 14 * 24 * 3600_000) throw new Error('You can book up to 14 days ahead');
      return true;
    }),
  body('images').optional().isArray({ max: 4 }).withMessage('Add up to 4 photos'),
  body('images.*').custom((v) => require('../services/storage').isOurPublicUrl(v, 'requests')).withMessage('Upload photos through MechaSpare'),
  body('vehicle.type').optional().isIn(VEHICLE_TYPES).withMessage('Choose the type of vehicle'),
  body('vehicle.fuel').optional({ values: 'falsy' }).isIn(FUELS).withMessage('Choose the fuel'),
  body('landmark').optional().isString().trim().isLength({ max: 120 }).withMessage('Keep the landmark under 120 characters'),
  body('voiceNote').optional({ values: 'falsy' }).custom(ourFile('voice')).withMessage('Record the voice note through MechaSpare'),
  body('place').optional().isIn(PLACES).withMessage('Choose where the work should be done'),
  body('askFirst').optional({ values: 'falsy' }).isMongoId(),
  body('fitOrder').optional().isMongoId(),
  body('problem').optional().isString().isLength({ max: 20 }),
  body('fixedJob').optional().isIn(Object.keys(FIXED_JOBS)).withMessage('That job isn’t on the price list'),
  body('tow.destination.coordinates').if(body('serviceType').equals('tow')).isArray({ min: 2, max: 2 }).withMessage('Choose where the car should be taken'),
  body('tow.destination.coordinates.0').if(body('serviceType').equals('tow')).isFloat({ min: -90, max: 90 }),
  body('tow.destination.coordinates.1').if(body('serviceType').equals('tow')).isFloat({ min: -180, max: 180 }),
  body('tow.destination.address').optional().isString().trim().isLength({ max: 200 })
];

const keep = (range) => (range ? { range: { min: range.min, fair: range.fair, max: range.max }, factor: range.factor } : {});

// @route   POST /api/services/request
// @desc    Create a new service request
// @access  Private (Customer only)
router.post('/request', serviceRequestValidation, validate, verifyToken, authorize('customer'), requirePhoneVerified, asyncHandler(async (req, res) => {
  const { vehicle, issue, details, location, pricing, scheduleDate, images, isEmergency, fitOrder, fixedJob, landmark, voiceNote } = req.body;
  const serviceType = fixedJob ? FIXED_JOBS[fixedJob].serviceType : req.body.serviceType;
  const paused = await rules.pauseOf(req.user._id);
  if (paused) return res.status(403).json({ message: rules.pauseMessage(paused.until, 'customer', paused.reason), pausedUntil: paused.until });
  let linkedOrder = null;
  if (fitOrder) {
    linkedOrder = await require('../models/Order').findOne({ _id: fitOrder, user: req.user._id, orderStatus: { $ne: 'cancelled' } });
    if (!linkedOrder) return res.status(400).json({ message: 'That order wasn’t found' });
  }
  const customerOffer = Number(pricing.customerOffer);
  if (fixedJob) {
    const listed = (await priceList()).fixedJobs.find((j) => j.id === fixedJob);
    if (!listed) return res.status(400).json({ message: 'That job isn’t on the price list any more' });
    // The customer must have seen the price they're agreeing to.
    if (customerOffer !== listed.price) return res.status(409).json({ message: `The price is now ${pkr(listed.price)}. Check it and book again.`, price: listed.price });
  }
  const { minCustomerOffer, limitPrices, jobsOff } = await Settings.current();
  if (!fixedJob && customerOffer < minCustomerOffer) {
    return res.status(400).json({ message: `The lowest offer is PKR ${minCustomerOffer.toLocaleString('en-US')}` });
  }
  const from = location.coordinates.map(Number);
  const towTo = serviceType === 'tow' ? req.body.tow.destination.coordinates.map(Number) : null;
  const km = towTo ? areaPrices.towKm(from, towTo, req.body.tow.km) : undefined;
  const problem = areaPrices.jobOf({ ...req.body, serviceType });
  if (jobsOff?.includes(problem || req.body.problem)) return res.status(400).json({ message: 'We don’t offer this kind of help right now' });
  const vehicleType = vehicle.type || 'car';
  const place = serviceType === 'tow' ? 'roadside' : req.body.place || 'roadside';
  // The range is kept with the request, so it doesn't change under anyone while they agree a price.
  const range = limitPrices ? await suggest({ job: problem, at: from, when: scheduleDate, km, vehicle: vehicleType, customer: req.user._id }) : null;
  const refused = areaPrices.outside(range, customerOffer);
  if (refused) return res.status(400).json({ message: refused, range });

  // Only client-owned fields are accepted; status, bids, payment and rating are server-controlled.
  const serviceData = {
    customer: req.user._id,
    serviceType,
    vehicle: {
      make: vehicle.make,
      model: vehicle.model,
      year: vehicle.year,
      color: vehicle.color,
      plateNumber: vehicle.plateNumber,
      type: vehicleType,
      fuel: vehicle.fuel || undefined
    },
    issue,
    details,
    landmark: landmark || undefined,
    voiceNote: voiceNote || undefined,
    place,
    location: {
      type: 'Point',
      coordinates: from,
      address: location.address,
      // Address ends with the city ("F-7 Markaz, Islamabad") when the app didn't send one.
      city: location.city || (typeof location.address === 'string' && location.address.includes(',') ? location.address.split(',').pop().trim().slice(0, 60) : undefined),
      province: location.province
    },
    autoAccept: !fixedJob && req.body.autoAccept === true,
    pricing: { customerOffer, ...keep(range) },
    problem: problem || (fixedJob ? undefined : req.body.problem),
    scheduleDate: scheduleDate ? new Date(scheduleDate) : undefined,
    isScheduled: !!scheduleDate,
    images: Array.isArray(images) ? images.slice(0, 4) : undefined,
    fitOrder: linkedOrder?._id,
    fixedJob,
    tow: serviceType === 'tow' ? {
      destination: { coordinates: towTo, address: req.body.tow.destination.address },
      km
    } : undefined,
    isEmergency: !scheduleDate && (['emergency', 'tow'].includes(serviceType) || !!isEmergency),
    status: 'pending'
  };

  // Booking a specific mechanic straight away (from the nearby-mechanics list).
  if (req.body.mechanic && !fixedJob && serviceType !== 'tow') {
    const mechanic = await Mechanic.findOne({
      _id: req.body.mechanic,
      verificationStatus: 'approved',
      isActive: true
    });
    if (!mechanic || await rules.pausedUntil(mechanic.user)) {
      return res.status(400).json({ message: 'Selected mechanic is not available' });
    }
    // Price is the customer's offer if it meets the mechanic's minimum, otherwise the
    // mechanic's counter-offer (same rule as /nearby-mechanics). Never a client-chosen number.
    const agreedPrice = customerOffer >= mechanic.minPrice ? customerOffer : mechanic.minPrice + 100;
    serviceData.mechanic = mechanic._id;
    serviceData.status = 'assigned';
    serviceData.pricing.mechanicPrice = agreedPrice;
    serviceData.pricing.finalPrice = agreedPrice;
  }

  serviceData.expiresAt = await requestEnds(serviceData);

  // Booking someone again: they see it first, everybody else after a while.
  if (req.body.askFirst && !serviceData.mechanic) {
    const again = await Mechanic.findOne({ _id: req.body.askFirst, verificationStatus: 'approved', isActive: true, 'availability.isAvailable': true }).populate('user', 'name location');
    const at = again?.user?.location?.coordinates;
    const ring = Array.isArray(at) ? RINGS_KM.find((r) => r >= distanceKm(at, from)) : null;
    if (!again || !ring || await rules.pauseOf(again.user._id) || await hasActiveJob(again._id)) return res.status(409).json({ message: 'This mechanic can’t come right now. Send your request to all mechanics nearby instead.', askEveryone: true });
    if (whyNot(again, serviceData)) return res.status(409).json({ message: 'This mechanic doesn’t do this kind of job. Send your request to all mechanics nearby instead.', askEveryone: true });
    serviceData.askFirst = { mechanic: again._id, until: new Date(Date.now() + (scheduleDate ? ASK_FIRST_FOR_BOOKING : ASK_FIRST_FOR)), opened: false };
    serviceData.searchKm = Math.max(ring, radiusOf(serviceData));
  }

  const serviceRequest = new ServiceRequest(serviceData);
  await serviceRequest.save();
  if (linkedOrder) {
    linkedOrder.fitting.requested = true;
    linkedOrder.fitting.serviceRequest = serviceRequest._id;
    await linkedOrder.save();
  }

  // Populate customer data for response
  await serviceRequest.populate('customer', `name${PHONE}`);
  
  // Open request: send it to nearby online mechanics so they can make offers.
  let notifiedMechanics = 0;
  if (!serviceRequest.mechanic) {
    notifiedMechanics = await broadcastJob(req.app.get('io'), serviceRequest);
    if (!notifiedMechanics && !serviceRequest.askFirst?.mechanic) {
      const wider = await widenSearch(req.app.get('io'), serviceRequest);
      notifiedMechanics = wider.notified;
      serviceRequest.searchKm = wider.searchKm;
    }
  }

  // If mechanic is assigned, populate mechanic data and notify
  if (serviceRequest.mechanic) {
    await serviceRequest.populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: `name${PHONE}` } });

    // Notify mechanic via Socket.io
    const io = req.app.get('io');
    if (io) {
      io.to(`mechanic-${serviceRequest.mechanic._id}`).emit('new-service-request', serviceRequest);
    }
  }

  res.status(201).json({
    message: 'Service request created successfully',
    serviceRequest,
    notifiedMechanics
  });
}));

// @route   GET /api/services/nearby-mechanics
// @desc    Find nearby mechanics for a service request
// @access  Private (Customer only)
router.post('/nearby-mechanics', [
  body('location.coordinates')
    .isArray({ min: 2, max: 2 })
    .withMessage('Coordinates must be an array of 2 numbers [lat, lng]'),
  body('maxDistance')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Max distance must be between 1 and 100 km'),
  body('customerOffer')
    .isFloat({ min: 0 })
    .withMessage('Customer offer must be a positive number')
], validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const { location, maxDistance = 50, customerOffer } = req.body;

  // 1. Find users (mechanics) nearby using the geospatial index on User model
  const nearbyUsers = await User.find({
    role: 'mechanic',
    ...(await rules.notPaused()),
    location: roughlyNear(location.coordinates, maxDistance)
  }).select('_id location');

  const userIds = nearbyUsers.filter((u) => distanceKm(u.location.coordinates, location.coordinates) <= maxDistance).map((u) => u._id);

  // 2. Find mechanic profiles for these users
  const mechanics = await Mechanic.find({
    user: { $in: userIds },
    'availability.isAvailable': true,
    'verificationStatus': 'approved',
    'isActive': true
  }).populate('user', `name${PHONE} avatar location`);

  // Filter mechanics based on customer offer and add pricing logic
  const availableMechanics = mechanics.filter((m) => worksAt(m)).map(mechanic => {
    const distance = mechanic.user.location ? 
      distanceKm(location.coordinates, mechanic.user.location.coordinates) : 
      Infinity;

    let status = 'counter-offer';
    let finalPrice = mechanic.minPrice + 100;

    if (customerOffer >= mechanic.minPrice) {
      status = 'accepted';
      finalPrice = customerOffer;
    }

    return {
      id: mechanic._id,
      name: mechanic.user.name,
      phone: mechanic.user.phone,
      avatar: mechanic.user.avatar,
      rating: mechanic.rating?.average || 0,
      ratingCount: mechanic.rating?.count || 0,
      specialties: mechanic.specialties,
      experience: mechanic.experience,
      location: mechanic.user.location,
      distance: Math.round(distance * 100) / 100, // Round to 2 decimal places
      eta: Math.round(distance * 2), // Rough estimate: 2 minutes per km
      minPrice: mechanic.minPrice,
      status,
      finalPrice
    };
  });

  // Sort by distance
  availableMechanics.sort((a, b) => a.distance - b.distance);

  res.json({
    mechanics: availableMechanics,
    totalFound: availableMechanics.length
  });
}));

// @route   PUT /api/services/:serviceId/accept-offer
// @desc    Accept mechanic's counter offer
// @access  Private (Customer only)
router.put('/:serviceId/accept-offer', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const serviceRequest = await ServiceRequest.findOne({
    _id: req.params.serviceId,
    customer: req.user._id,
    status: 'assigned'
  });

  if (!serviceRequest) {
    return res.status(404).json({ message: 'Service request not found or not in assigned state' });
  }

  if (!serviceRequest.pricing.mechanicPrice) {
    return res.status(400).json({ message: 'No counter offer to accept' });
  }

  serviceRequest.pricing.finalPrice = serviceRequest.pricing.mechanicPrice;
  serviceRequest.status = 'accepted';
  serviceRequest.acceptedAt = new Date();
  
  await serviceRequest.save();

  res.json({
    message: 'Offer accepted successfully',
    serviceRequest
  });
}));

// @route   POST /api/services/:serviceId/assign-mechanic
// @desc    Assign a mechanic to a service request
// @access  Private (Customer only)
router.post('/:serviceId/assign-mechanic', [
  body('mechanicId')
    .isMongoId()
    .withMessage('Invalid mechanic ID'),
  body('finalPrice')
    .isFloat({ min: 0 })
    .withMessage('Final price must be a positive number')
], validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const { mechanicId, finalPrice } = req.body;

  const serviceRequest = await ServiceRequest.findOne({
    _id: req.params.serviceId,
    customer: req.user._id,
    status: 'pending'
  });

  if (!serviceRequest) {
    return res.status(404).json({ message: 'Service request not found or already processed' });
  }

  const mechanic = await Mechanic.findOne({ _id: mechanicId, verificationStatus: 'approved', isActive: true });
  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic not found or not available' });
  }

  // If the mechanic bid on this job, the agreed price is their bid; otherwise the
  // customer's price must at least meet the mechanic's minimum.
  const bid = serviceRequest.bids.find((b) => String(b.mechanic) === String(mechanic._id));
  const agreedPrice = bid ? bid.price : Number(finalPrice);
  if (!bid && agreedPrice < mechanic.minPrice) {
    return res.status(400).json({ message: `Price must be at least ${mechanic.minPrice}` });
  }

  serviceRequest.bids.forEach((b) => {
    b.status = String(b.mechanic) === String(mechanic._id) ? 'accepted' : 'rejected';
  });
  serviceRequest.mechanic = mechanic._id;
  serviceRequest.status = 'assigned';
  serviceRequest.pricing.finalPrice = agreedPrice;
  serviceRequest.pricing.mechanicPrice = agreedPrice;
  await serviceRequest.save();

  // Populate mechanic data
  await serviceRequest.populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: `name${PHONE}` } });

  // Notify mechanic via Socket.io
  const io = req.app.get('io');
  if (io) {
    io.to(`mechanic-${mechanicId}`).emit('new-service-request', serviceRequest);
  }

  res.json({
    message: 'Mechanic assigned successfully',
    serviceRequest
  });
}));

// @route   GET /api/services/:serviceId/status
// @desc    Get service request status
// @access  Private
router.get('/:serviceId/status', verifyToken, asyncHandler(async (req, res) => {
  const serviceRequest = await ServiceRequest.findById(req.params.serviceId)
    .populate('customer', `name${PHONE}`)
    .populate({ path: 'mechanic', select: 'user rating specialties completedJobs workshop vehicle', populate: { path: 'user', select: `name${PHONE} avatar location` } })
    .populate({
      path: 'bids.mechanic',
      select: '-idDocuments -reviews -bankDetails -earnings',
      populate: {
        path: 'user',
        select: `name${PHONE} avatar location`
      }
    });

  if (!serviceRequest) {
    return res.status(404).json({ message: 'Service request not found' });
  }

  // ObjectIds must be compared as strings; `===` against an ObjectId is always false.
  const mechanicId = await findMechanicIdForUser(req.user);
  const access = getServiceAccess(req.user, serviceRequest, mechanicId);

  if (!access.isAdmin && !access.isCustomer && !access.isAssignedMechanic && !access.isBidder) {
    return res.status(403).json({ message: 'Access denied' });
  }

  const seen = serviceRequest.toObject();
  const booked = ACTIVE_STATUSES.includes(serviceRequest.status);
  const side = access.isCustomer ? 'customer' : access.isAssignedMechanic ? 'mechanic' : 'admin';
  // The mechanic has to get the code from the customer, at the car.
  if (booked && serviceRequest.status !== 'in_progress' && side !== 'mechanic' && (access.isCustomer || access.isAdmin)) seen.startCode = await rules.startCodeOf(serviceRequest._id);
  if (booked && (access.isCustomer || access.isAssignedMechanic)) seen.cancelling = await rules.cancelPreview(serviceRequest, side, req.user._id, mechanicId);
  if (access.isCustomer && seen.fakeReport) delete seen.fakeReport.note; // written for our team
  res.json({ serviceRequest: seen });
}));

// @route   GET /api/services/:serviceId/messages
// @desc    The chat between the customer and the booked mechanic
// @access  Private (those two, or an admin)
router.get('/:serviceId/messages', verifyToken, asyncHandler(async (req, res) => {
  const job = await ServiceRequest.findById(req.params.serviceId).select('customer mechanic');
  if (!job) return res.status(404).json({ message: 'Service request not found' });
  const mechanicId = await findMechanicIdForUser(req.user);
  const access = getServiceAccess(req.user, job, mechanicId);
  if (!access.isAdmin && !access.isCustomer && !access.isAssignedMechanic) return res.status(403).json({ message: 'Access denied' });
  const newest = await ChatMessage.find({ service: job._id }).sort({ createdAt: -1 }).limit(200);
  res.json({ messages: newest.reverse().map((m) => m.forChat()) });
}));

// ---------------------------------------------------------------------------
// Offer-based matching (inDrive style)
// ---------------------------------------------------------------------------

const populateOffers = (query) => query.populate({
  path: 'bids.mechanic',
  select: 'user rating completedJobs experience specialties vehicle workshop',
  populate: { path: 'user', select: 'name avatar location' }
});

// @route   GET /api/services/active
// @desc    The customer's current request (open, or with a mechanic on it), if any
// @access  Private (Customer only)
router.get('/active', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const serviceRequest = await ServiceRequest.findOne({
    customer: req.user._id,
    status: { $in: ['pending', ...ACTIVE_STATUSES] }
  }).sort({ createdAt: -1 });
  if (serviceRequest && isOver(serviceRequest)) {
    await closeOver(req.app.get('io'), serviceRequest);
    return res.json({ serviceRequest: null });
  }
  res.json({ serviceRequest });
}));

/** Nobody took it: a price more likely to work, or null when it's already the highest. */
const higherOffer = (job) => {
  if (job.fixedJob) return null;
  const { customerOffer, range } = job.pricing;
  const next = Math.ceil(Math.max(customerOffer * 1.15, range?.fair || 0) / 50) * 50;
  const price = range?.max ? Math.min(next, range.max) : next;
  return price > customerOffer ? price : null;
};

// @route   GET /api/services/:serviceId/offers
// @desc    Offers mechanics have made on an open request
// @access  Private (Customer who owns it)
router.get('/:serviceId/offers', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const job = await populateOffers(ServiceRequest.findOne({ _id: req.params.serviceId, customer: req.user._id }).select('+seenBy'));
  if (!job) return res.status(404).json({ message: 'Service request not found' });

  const me = await User.findById(req.user._id).select('favoriteMechanics').lean();
  const favs = new Set((me?.favoriteMechanics || []).map(String));
  // Favourite mechanics first, then cheapest, then closest.
  if (isOver(job)) {
    await closeOver(req.app.get('io'), job);
    return res.json({ status: 'cancelled', expired: true, offers: [], higherOffer: higherOffer(job) });
  }
  const io = req.app.get('io');
  const settings = await Settings.current();
  if (askFirstOver(job)) {
    const opened = await openToAll(io, job);
    if (opened) { job.askFirst = opened.askFirst; job.searchKm = opened.searchKm; job.expiresAt = opened.expiresAt; }
  } else if (shouldWiden(job, Date.now(), settings.ringSeconds * 1000)) job.searchKm = (await widenSearch(io, job)).searchKm;
  const offers = markBest(job.bids
    .filter((b) => isLive(b) && b.mechanic)
    .map((b) => ({ ...formatOffer(b, job), isFavorite: favs.has(String(b.mechanic._id || b.mechanic)) }))
    .sort((a, b) => (b.isFavorite - a.isFavorite) || a.price - b.price || (a.eta ?? 99) - (b.eta ?? 99)));

  const open = job.status === 'pending';
  const asking = open && job.askFirst?.mechanic && !job.askFirst.opened && job.askFirst.until > Date.now()
    ? { name: (await Mechanic.findById(job.askFirst.mechanic).select('user').populate('user', 'name').lean())?.user?.name || '', secondsLeft: Math.round((job.askFirst.until - Date.now()) / 1000) } : null;
  const near = open ? (await findNearbyMechanics(job.location.coordinates, radiusOf(job), { free: true })).filter((m) => !whyNot(m, job)).length : 0;
  const expired = job.cancellation?.by === 'system';
  res.json({ near, asking, secondsLeft: open && !job.isScheduled ? Math.max(0, Math.round((endsAt(job) - Date.now()) / 1000)) : null, higherOffer: expired ? higherOffer(job) : undefined,
    status: job.status, expired, autoAccept: !!job.autoAccept, customerOffer: job.pricing.customerOffer, offers, seen: job.seenBy?.length || 0, searchKm: radiusOf(job), widened: !!job.searchKm });
}));

// @route   PUT /api/services/:serviceId/offer
// @desc    Customer changes the price they're offering while still searching
// @access  Private (Customer who owns it)
router.put('/:serviceId/offer', [
  body('amount').isFloat({ min: 100, max: 500000 }).withMessage('Offer must be between PKR 100 and 500,000')
], validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const job = await ServiceRequest.findOne({ _id: req.params.serviceId, customer: req.user._id, status: 'pending' });
  if (!job) return res.status(404).json({ message: 'Open request not found' });
  if (job.fixedJob) return res.status(400).json({ message: 'This job has a set price' });
  const { minCustomerOffer } = await require('../models/Settings').current();
  if (Number(req.body.amount) < minCustomerOffer) {
    return res.status(400).json({ message: `The lowest offer is PKR ${minCustomerOffer.toLocaleString('en-US')}` });
  }

  const refused = areaPrices.outside(job.pricing.range, Math.round(Number(req.body.amount)));
  if (refused) return res.status(400).json({ message: refused });

  // Offers made at the old price no longer count, and everyone gets the request again.
  const changed = await cancelOffers(job._id, { 'pricing.customerOffer': Math.round(Number(req.body.amount)), ...(job.isScheduled ? {} : { expiresAt: await requestEnds(job) }) });
  if (!changed) return res.status(404).json({ message: 'Open request not found' });

  const io = req.app.get('io');
  const notified = await broadcastJob(io, changed, 'job-updated', { clear: true, news: say('The customer now offers {price}', { price: pkr(changed.pricing.customerOffer) }) });
  if (io) io.to(`service-${job._id}`).emit('offer-changed', { serviceRequestId: job._id, customerOffer: changed.pricing.customerOffer });

  res.json({ message: 'Offer updated', customerOffer: changed.pricing.customerOffer, notifiedMechanics: notified });
}));

// @route   PUT /api/services/:serviceId/details  { location?, landmark?, problem?, issue?, serviceType?, details?, amount? }
// @desc    Customer corrects the place or the problem, instead of cancelling. Offers have to be made
//          again; a mechanic who is already booked has to agree to the change before setting off.
// @access  Private (Customer who owns it)
router.put('/:serviceId/details', [
  body('location.coordinates').if(body('location').exists()).isArray({ min: 2, max: 2 }),
  body('location.coordinates.0').if(body('location').exists()).isFloat({ min: -90, max: 90 }),
  body('location.coordinates.1').if(body('location').exists()).isFloat({ min: -180, max: 180 }),
  body('location.address').optional().isString().trim().isLength({ max: 200 }),
  body('landmark').optional().isString().trim().isLength({ max: 120 }).withMessage('Keep the landmark under 120 characters'),
  body('problem').optional().isString().isLength({ max: 20 }),
  body('issue').if(body('problem').exists()).trim().isLength({ min: 10, max: 500 }).withMessage('Issue description must be between 10 and 500 characters'),
  body('serviceType').optional().isIn(['emergency', 'maintenance', 'repair', 'diagnostic']),
  body('details').optional().isString().trim().isLength({ max: 1000 }),
  body('amount').optional().isFloat({ min: 100, max: 500000 }).withMessage('Offer must be between PKR 100 and 500,000')
], validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const job = await ServiceRequest.findOne({ _id: req.params.serviceId, customer: req.user._id });
  if (!job) return res.status(404).json({ message: 'Service request not found' });
  if (!['pending', 'accepted', 'assigned'].includes(job.status)) return res.status(409).json({ message: 'Your mechanic has already set off, so this can’t be changed. Message or call them instead.' });
  const { location, landmark, problem, details } = req.body;
  if (problem && (job.serviceType === 'tow' || job.fixedJob || job.guaranteeOf)) return res.status(400).json({ message: 'The problem can’t be changed for this kind of request' });
  const { limitPrices, minCustomerOffer, jobsOff } = await Settings.current();
  if (problem && jobsOff?.includes(problem)) return res.status(400).json({ message: 'We don’t offer this kind of help right now' });

  const set = {};
  const what = [];
  if (location) {
    set['location.coordinates'] = location.coordinates.map(Number);
    set['location.address'] = location.address;
    set['location.city'] = location.address?.includes(',') ? location.address.split(',').pop().trim().slice(0, 60) : undefined;
    what.push('place');
  }
  if (landmark !== undefined && landmark !== (job.landmark || '')) { set.landmark = landmark; if (!location) what.push('landmark'); }
  if (problem && problem !== job.problem) {
    Object.assign(set, { problem, issue: req.body.issue, serviceType: req.body.serviceType || job.serviceType });
    what.push('problem');
  }
  if (details !== undefined) set.details = details;
  if (!Object.keys(set).length) return res.json({ message: 'Nothing changed', serviceRequest: job });
  const at = set['location.coordinates'] || job.location.coordinates;
  if (location && job.serviceType === 'tow') set['tow.km'] = areaPrices.towKm(at, job.tow.destination.coordinates);
  const io = req.app.get('io');

  if (job.status === 'pending') {
    let range = null;
    const amount = req.body.amount !== undefined ? Math.round(Number(req.body.amount)) : job.pricing.customerOffer;
    if (!job.fixedJob) {
      const kind = areaPrices.jobOf({ serviceType: set.serviceType || job.serviceType, problem: set.problem || job.problem });
      range = limitPrices ? await suggest({ job: kind, at, when: job.isScheduled ? job.scheduleDate : undefined, km: set['tow.km'] ?? job.tow?.km, vehicle: job.vehicle.type, customer: req.user._id }) : null;
      const refused = amount < minCustomerOffer ? `The lowest offer is PKR ${minCustomerOffer.toLocaleString('en-US')}` : areaPrices.outside(range, amount);
      if (refused) return res.status(409).json({ message: refused, range });
      Object.assign(set, { 'pricing.customerOffer': amount, 'pricing.range': range ? { min: range.min, fair: range.fair, max: range.max } : null, 'pricing.factor': range?.factor });
    }
    if (!job.isScheduled) set.expiresAt = await requestEnds(job);
    // Those near the old place are told it's gone; the search starts again at the new one.
    if (location) { await broadcastJob(io, job, 'job-removed'); set.searchKm = null; set.searchWidenedAt = null; }
    Object.keys(set).forEach((k) => set[k] === undefined && delete set[k]);
    const changed = await cancelOffers(job._id, set);
    if (!changed) return res.status(409).json({ message: 'This request has just changed. Look at it again first.' });
    let notified = await broadcastJob(io, changed, location ? 'new-job' : 'job-updated', { clear: true, news: location ? undefined : say('A request near you changed') });
    if (!notified) notified = (await widenSearch(io, changed)).notified;
    return res.json({ message: 'Your request was updated', serviceRequest: await ServiceRequest.findById(job._id), notifiedMechanics: notified });
  }

  Object.keys(set).forEach((k) => set[k] === undefined && delete set[k]);
  const saved = await ServiceRequest.findOneAndUpdate(
    { _id: job._id, status: job.status }, { $set: { ...set, ...(what.length ? { change: { at: new Date(), what } } : {}) } }, { returnDocument: 'after' }
  );
  if (!saved) return res.status(409).json({ message: 'This request has just changed. Look at it again first.' });
  if (io) io.to(`mechanic-${job.mechanic}`).emit('service-status-updated', { serviceRequestId: job._id, status: job.status, timestamp: new Date() });
  if (what.length) push.toMechanic(job.mechanic, { title: say('The customer changed the job'), body: say('Look at the changes and agree before you set off.'), url: `/mechanic/job/${job._id}`, tag: `job-${job._id}` });
  return res.json({ message: 'Your mechanic was told about the change', serviceRequest: saved });
}));

// @route   GET /api/services/fees
// @desc    What the customer owes from cancelled jobs; it's added to their next bill
router.get('/fees', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const owed = await wallet.owedBy(req.user._id);
  res.json({ total: owed.reduce((sum, j) => sum + j.cancellation.fee.amount, 0), fees: owed.map((j) => ({ _id: j._id, issue: j.issue, at: j.cancellation.at, ...j.toObject().cancellation.fee })) });
}));

// @route   PUT /api/services/:serviceId/auto-accept
// @desc    Book the first mechanic who agrees to the customer's price, or stop doing that
// @access  Private (Customer who owns it)
router.put('/:serviceId/auto-accept', [body('on').isBoolean({ strict: true })], validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const job = await ServiceRequest.findOneAndUpdate(
    { _id: req.params.serviceId, customer: req.user._id, status: 'pending', fixedJob: null }, { $set: { autoAccept: req.body.on } }, { returnDocument: 'after' }
  );
  if (!job) return res.status(404).json({ message: 'Open request not found' });
  res.json({ autoAccept: job.autoAccept });
}));

// @route   POST /api/services/:serviceId/again
// @desc    The mechanic cancelled: send the same request out again
// @access  Private (Customer who owns it)
router.post('/:serviceId/again', verifyToken, authorize('customer'), requirePhoneVerified, asyncHandler(async (req, res) => {
  const old = await ServiceRequest.findOne({ _id: req.params.serviceId, customer: req.user._id, status: 'cancelled' });
  const recent = old?.cancellation?.at && Date.now() - old.cancellation.at < 24 * 3600_000;
  if (!recent || !['mechanic', 'system'].includes(old.cancellation.by) || old.guaranteeOf || old.fitOrder) return res.status(400).json({ message: 'Make a new request for this one' });
  const paused = await rules.pauseOf(req.user._id);
  if (paused) return res.status(403).json({ message: rules.pauseMessage(paused.until, 'customer', paused.reason), pausedUntil: paused.until });
  const open = await ServiceRequest.exists({ customer: req.user._id, isScheduled: { $ne: true }, status: { $in: ['pending', ...ACTIVE_STATUSES] } });
  if (open) return res.status(409).json({ message: 'You already have a request open' });
  if (old.fixedJob) {
    const listed = (await priceList()).fixedJobs.find((j) => j.id === old.fixedJob);
    if (listed?.price !== old.pricing.customerOffer) return res.status(400).json({ message: 'Make a new request for this one' });
  }
  const { serviceType, vehicle, issue, details, problem, location, images, fixedJob, tow, isEmergency, autoAccept, pricing, landmark, voiceNote, place } = old.toObject();
  // They can raise the price at the same time.
  const amount = !fixedJob && req.body?.amount !== undefined ? Math.round(Number(req.body.amount)) : pricing.customerOffer;
  if (!(amount >= 100)) return res.status(400).json({ message: 'Offer must be between PKR 100 and 500,000' });
  const refused = amount === pricing.customerOffer ? null : areaPrices.outside(pricing.range, amount);
  if (refused) return res.status(400).json({ message: refused });
  const later = old.isScheduled && old.scheduleDate > Date.now() + 25 * 60_000;
  const job = await ServiceRequest.create({
    customer: req.user._id, serviceType, vehicle, issue, details, problem, location, images, fixedJob, tow: tow?.destination?.coordinates ? tow : undefined, isEmergency, autoAccept, landmark, voiceNote, place,
    pricing: { customerOffer: amount, range: pricing.range, factor: pricing.factor }, expiresAt: await requestEnds({ isScheduled: later }), isScheduled: later, scheduleDate: later ? old.scheduleDate : undefined,
    skippedBy: old.mechanic ? [old.mechanic] : undefined // not the one who just cancelled
  });
  const io = req.app.get('io');
  let notified = await broadcastJob(io, job);
  if (!notified) notified = (await widenSearch(io, job)).notified;
  res.status(201).json({ serviceRequest: job, notifiedMechanics: notified });
}));

// @route   POST /api/services/:serviceId/offers/:offerId/accept
// @desc    Customer accepts a mechanic's offer; the mechanic is booked at that price
// @access  Private (Customer who owns it)
router.post('/:serviceId/offers/:offerId/accept', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const job = await ServiceRequest.findOne({ _id: req.params.serviceId, customer: req.user._id, status: 'pending' });
  if (!job) return res.status(404).json({ message: 'This request is no longer open' });

  const bid = job.bids.id(req.params.offerId);
  if (!isLive(bid)) return res.status(404).json({ message: 'This offer is no longer available' });

  const mechanic = await Mechanic.findOne({ _id: bid.mechanic, verificationStatus: 'approved', isActive: true });
  if (!mechanic) return res.status(409).json({ message: 'This mechanic is no longer available' });
  if (await hasActiveJob(mechanic._id, job._id)) {
    bid.status = 'rejected';
    await job.save();
    return res.status(409).json({ message: 'This mechanic just took another job. Pick another offer.' });
  }

  // The mechanic committed to this price by making the offer, so the job is accepted straight away.
  // One step: every other offer closes, and a mechanic can't be given two jobs.
  const io = req.app.get('io');
  const taken = await book(io, job, mechanic._id, bid.price, { bids: { $elemMatch: { _id: bid._id, status: 'pending', price: bid.price } } });
  if (!taken) return res.status(409).json({ message: 'This offer just changed. Pick again.' });
  if (io) notifyBidders(io, taken, 'job-taken', {}, mechanic._id);
  push.toMechanic(mechanic._id, {
    title: say('You got the job: {price}', { price: pkr(bid.price) }),
    body: say('{issue} at {place}. Head over when you’re ready.', { issue: sayIssue(job.issue, 'A customer'), place: job.location?.address || say('the pinned location') }),
    url: '/mechanic/jobs',
    tag: `job-${job._id}`
  });

  res.json({ message: 'Mechanic booked', serviceRequest: taken });
}));

// @route   PUT /api/services/:serviceId/offers/:offerId/counter
// @desc    Customer answers one mechanic with their own price; taking it books the mechanic (POST /mechanics/jobs/:id/bid)
// @access  Private (Customer who owns it)
router.put('/:serviceId/offers/:offerId/counter', [
  body('amount').isFloat({ min: 100, max: 500000 }).withMessage('Offer must be between PKR 100 and 500,000')
], validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const job = await ServiceRequest.findOne({ _id: req.params.serviceId, customer: req.user._id, status: 'pending' });
  if (!job) return res.status(404).json({ message: 'This request is no longer open' });
  const bid = job.bids.id(req.params.offerId);
  if (!isLive(bid)) return res.status(404).json({ message: 'This offer is no longer available' });

  const amount = Math.round(Number(req.body.amount));
  if (amount >= bid.price) return res.status(400).json({ message: 'Your price must be lower than theirs. To take their price, press Accept.' });
  const { minCustomerOffer } = await require('../models/Settings').current();
  if (amount < minCustomerOffer) return res.status(400).json({ message: `The lowest offer is PKR ${minCustomerOffer.toLocaleString('en-US')}` });
  const refused = areaPrices.outside(job.pricing.range, amount);
  if (refused) return res.status(400).json({ message: refused });

  const ends = await offerEnds(job);
  // Only if the mechanic hasn't changed their price in the meantime.
  const saved = await ServiceRequest.updateOne(
    { _id: job._id, status: 'pending', bids: { $elemMatch: { _id: bid._id, status: 'pending', price: bid.price } } },
    { $set: { 'bids.$.counter': amount, 'bids.$.expiresAt': ends } } // time for the mechanic to answer
  );
  if (!saved.matchedCount) return res.status(409).json({ message: 'This offer just changed. Look at the new price first.' });

  const io = req.app.get('io');
  if (io) io.to(`mechanic-${bid.mechanic}`).emit('customer-counter', { serviceRequestId: job._id, price: amount, myBid: bid.price, secondsLeft: secondsLeft({ expiresAt: ends }) });
  push.toMechanic(bid.mechanic, {
    title: say('The customer offers you {price}', { price: pkr(amount) }),
    body: say('You asked for {price}. Take it to get the job, or send another price.', { price: pkr(bid.price) }),
    url: '/mechanic/jobs',
    tag: `new-job-${job._id}`
  });
  return res.json({ message: 'Your price was sent to the mechanic', counter: amount, secondsLeft: secondsLeft({ expiresAt: ends }) });
}));

// @route   POST /api/services/:serviceId/offers/:offerId/decline
// @desc    Customer declines one offer and keeps waiting for others
// @access  Private (Customer who owns it)
router.post('/:serviceId/offers/:offerId/decline', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const job = await ServiceRequest.findOne({ _id: req.params.serviceId, customer: req.user._id, status: 'pending' });
  if (!job) return res.status(404).json({ message: 'This request is no longer open' });

  const bid = job.bids.id(req.params.offerId);
  if (!bid || bid.status !== 'pending') return res.status(404).json({ message: 'Offer not found' });

  bid.status = 'rejected';
  await job.save();

  const io = req.app.get('io');
  if (io) io.to(`mechanic-${bid.mechanic}`).emit('offer-declined', { serviceRequestId: job._id });

  res.json({ message: 'Offer declined' });
}));

// @route   PUT /api/services/:serviceId/cancel
// @desc    Cancel a service request
// @access  Private
router.put('/:serviceId/cancel', [
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Cancellation reason cannot exceed 200 characters')
], validate, verifyToken, asyncHandler(async (req, res) => {
  const serviceRequest = await ServiceRequest.findById(req.params.serviceId);

  if (!serviceRequest) {
    return res.status(404).json({ message: 'Service request not found' });
  }

  const mechanicId = await findMechanicIdForUser(req.user);
  const access = getServiceAccess(req.user, serviceRequest, mechanicId);

  if (!access.isAdmin && !access.isCustomer && !access.isAssignedMechanic) {
    return res.status(403).json({ message: 'Access denied' });
  }

  // Work already under way can't be cancelled from the app.
  if (['in_progress', 'completed', 'cancelled'].includes(serviceRequest.status)) {
    return res.status(400).json({ message: 'Service request cannot be cancelled' });
  }

  const by = access.isCustomer ? 'customer' : access.isAssignedMechanic ? 'mechanic' : 'admin';
  const late = rules.isLateCancel(serviceRequest, by);
  const letDown = late && by === 'mechanic' && ['on_the_way', 'arrived'].includes(serviceRequest.status);
  const atCar = by === 'mechanic' && serviceRequest.status === 'arrived';
  if (atCar && !req.body.reason) return res.status(400).json({ message: 'Say why you’re cancelling. Our team looks at every job cancelled at the car.' });
  const fee = await rules.cancelFee(serviceRequest, by);
  const was = serviceRequest.status;
  const cancelled = await ServiceRequest.updateOne({ _id: serviceRequest._id, status: was }, { $set: {
    status: 'cancelled', cancellationReason: req.body.reason || 'No reason provided',
    cancellation: { by, at: new Date(), late, ...(fee ? { fee: { ...fee, status: 'due' } } : {}), ...(atCar ? { review: 'open' } : {}) }
  }, $unset: { change: 1 } });
  if (!cancelled.modifiedCount) return res.status(409).json({ message: 'This job has already changed' });
  Object.assign(serviceRequest, await ServiceRequest.findById(serviceRequest._id).select('status cancellation cancellationReason').then((j) => ({ status: j.status, cancellation: j.cancellation, cancellationReason: j.cancellationReason })));
  if (letDown) {
    const me = await Mechanic.findById(mechanicId);
    me.letDowns = [...(me.letDowns || []).filter((d) => Date.now() - d < 30 * 86400_000), new Date()];
    me.updateRating();
    await me.save();
  }
  if (atCar) {
    require('../utils/notifyAdmins').notifyAdmins({ title: 'A mechanic cancelled at the car', body: `${req.user.name}: ${req.body.reason}. ${serviceRequest.issue}`, url: '/admin/problems', tag: `cancel-${serviceRequest._id}`, button: 'Decide' }).catch(() => {});
  }
  const warning = [late ? await rules.afterLateCancel(req.user._id, by, mechanicId) : '', fee ? `PKR ${fee.amount.toLocaleString('en-US')} for the mechanic’s trip will be added to your next bill.` : ''].filter(Boolean).join(' ');
  // The free repair still has to happen.
  if (serviceRequest.guaranteeOf) await ServiceRequest.updateOne({ _id: serviceRequest.guaranteeOf }, { $set: { 'guarantee.claim.status': 'open' }, $unset: { 'guarantee.claim.visit': 1 } });

  const io = req.app.get('io');
  if (io) {
    const payload = { serviceRequestId: serviceRequest._id, status: 'cancelled', timestamp: new Date() };
    io.to(`user-${serviceRequest.customer}`).emit('service-status-updated', payload);
    io.to(`service-${serviceRequest._id}`).emit('service-status-updated', payload);
    if (serviceRequest.mechanic) io.to(`mechanic-${serviceRequest.mechanic}`).emit('service-status-updated', payload);
    // Mechanics still looking at the open request should drop it.
    notifyBidders(io, serviceRequest, 'job-removed', { reason: 'cancelled' }, serviceRequest.mechanic);
    if (!serviceRequest.mechanic) broadcastJob(io, serviceRequest, 'job-removed').catch(() => {});
  }
  if (serviceRequest.mechanic && !access.isAssignedMechanic) {
    push.toMechanic(serviceRequest.mechanic, {
      title: say('Job cancelled'),
      body: say('The customer cancelled: {issue}.', { issue: sayIssue(serviceRequest.issue, 'their request') }),
      url: '/mechanic/jobs',
      tag: `job-${serviceRequest._id}`
    });
  } else if (access.isAssignedMechanic) {
    push.toUser(serviceRequest.customer, {
      title: say('Your mechanic cancelled'),
      body: say('Request again to get new offers from mechanics nearby.'),
      url: '/request-service',
      tag: `job-${serviceRequest._id}`
    });
  }

  res.json({
    message: 'Service request cancelled successfully',
    warning,
    serviceRequest
  });
}));

// @route   PUT /api/services/:serviceId/update-status
// @desc    Update service request status (Mechanic only)
// @access  Private (Mechanic only)
router.put('/:serviceId/update-status', [
  body('status')
    .isIn(['on_the_way', 'arrived', 'in_progress', 'completed'])
    .withMessage('Invalid status update'),
  body('finalPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Final price must be a positive number')
], validate, verifyToken, authorize('mechanic'), asyncHandler(async (req, res) => {
  const { status, finalPrice, code } = req.body;

  const mechanicId = await findMechanicIdForUser(req.user);
  if (!mechanicId) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  // Only the assigned mechanic can move the job along.
  const serviceRequest = await ServiceRequest.findOne({ _id: req.params.serviceId, mechanic: mechanicId });
  if (!serviceRequest) {
    return res.status(404).json({ message: 'Service request not found' });
  }

  const error = await applyStatusChange(serviceRequest, status, { finalPrice, code });
  if (error) {
    return res.status(400).json({ message: error });
  }
  await serviceRequest.save();

  // Notify customer via Socket.io
  const io = req.app.get('io');
  if (io) {
    io.to(`user-${serviceRequest.customer}`).emit('service-status-updated', {
      serviceRequestId: serviceRequest._id,
      status,
      timestamp: new Date()
    });
  }

  res.json({
    message: 'Status updated successfully',
    serviceRequest
  });
}));

// @route   POST /api/services/:serviceId/rate
// @desc    Rate a completed service
// @access  Private (Customer only)
router.post('/:serviceId/rate', [
  body('rating')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be between 1 and 5'),
  body('comment')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Comment cannot exceed 500 characters'),
  body('tags').optional().isArray({ max: 5 }).withMessage('Pick up to 5'),
  body('tags.*').isIn(FOR_MECHANIC)
], validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const { rating, comment } = req.body;
  const tags = req.body.tags?.length ? [...new Set(req.body.tags)] : undefined;

  const serviceRequest = await ServiceRequest.findOne({
    _id: req.params.serviceId,
    customer: req.user._id,
    status: 'completed'
  }).populate('mechanic');

  if (!serviceRequest) {
    return res.status(404).json({ message: 'Completed service request not found' });
  }

  if (serviceRequest.rating.customerRating) {
    return res.status(400).json({ message: 'Service already rated' });
  }

  // Update service request rating
  serviceRequest.rating.customerRating = rating;
  serviceRequest.rating.customerComment = comment;
  serviceRequest.rating.customerTags = tags;
  await serviceRequest.save();

  // Update mechanic rating
  const mechanic = serviceRequest.mechanic;
  if (!mechanic) {
    return res.json({ message: 'Service rated successfully', rating: { rating, comment } });
  }
  mechanic.reviews.push({
    user: req.user._id,
    rating,
    comment,
    tags,
    createdAt: new Date()
  });
  mechanic.updateRating();
  await mechanic.save();
  await require('../utils/ratingRules').check(mechanic, req.app.get('io'));

  res.json({
    message: 'Service rated successfully',
    rating: {
      rating: serviceRequest.rating.customerRating,
      comment: serviceRequest.rating.customerComment
    }
  });
}));

module.exports = router;
