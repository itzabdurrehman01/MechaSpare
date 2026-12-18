const express = require('express');
const { body } = require('express-validator');
const { verifyToken, authorize, optionalAuth } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const ServiceRequest = require('../models/ServiceRequest');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const {
  getServiceAccess,
  findMechanicIdForUser,
  applyStatusChange,
  distanceKm
} = require('../utils/serviceLifecycle');

const router = express.Router();

// Service request validation
const serviceRequestValidation = [
  body('serviceType')
    .isIn(['emergency', 'maintenance', 'repair', 'diagnostic'])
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
    .withMessage('Customer offer must be a positive number')
];

// @route   POST /api/services/request
// @desc    Create a new service request
// @access  Private (Customer only)
router.post('/request', serviceRequestValidation, validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const { serviceType, vehicle, issue, details, location, pricing, scheduleDate, images, isEmergency } = req.body;
  const customerOffer = Number(pricing.customerOffer);

  // Only client-owned fields are accepted; status, bids, payment and rating are server-controlled.
  const serviceData = {
    customer: req.user._id,
    serviceType,
    vehicle: {
      make: vehicle.make,
      model: vehicle.model,
      year: vehicle.year,
      color: vehicle.color,
      plateNumber: vehicle.plateNumber
    },
    issue,
    details,
    location: {
      type: 'Point',
      coordinates: location.coordinates.map(Number),
      address: location.address,
      city: location.city,
      province: location.province
    },
    pricing: { customerOffer },
    scheduleDate: scheduleDate || req.body.schedule || undefined,
    images: Array.isArray(images) ? images : undefined,
    isEmergency: serviceType === 'emergency' || !!isEmergency,
    status: 'pending'
  };

  // Booking a specific mechanic straight away (from the nearby-mechanics list).
  if (req.body.mechanic) {
    const mechanic = await Mechanic.findOne({
      _id: req.body.mechanic,
      verificationStatus: 'approved',
      isActive: true
    });
    if (!mechanic) {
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

  const serviceRequest = new ServiceRequest(serviceData);
  await serviceRequest.save();

  // Populate customer data for response
  await serviceRequest.populate('customer', 'name phone');
  
  // If mechanic is assigned, populate mechanic data and notify
  if (serviceRequest.mechanic) {
    await serviceRequest.populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name phone' } });

    // Notify mechanic via Socket.io
    const io = req.app.get('io');
    if (io) {
      io.to(`mechanic-${serviceRequest.mechanic._id}`).emit('new-service-request', serviceRequest);
    }
  }

  res.status(201).json({
    message: 'Service request created successfully',
    serviceRequest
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
    location: {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: location.coordinates
        },
        $maxDistance: maxDistance * 1000 // Convert km to meters
      }
    }
  }).select('_id location');

  const userIds = nearbyUsers.map(user => user._id);

  // 2. Find mechanic profiles for these users
  const mechanics = await Mechanic.find({
    user: { $in: userIds },
    'availability.isAvailable': true,
    'verificationStatus': 'approved',
    'isActive': true
  }).populate('user', 'name phone avatar location');

  // Filter mechanics based on customer offer and add pricing logic
  const availableMechanics = mechanics.map(mechanic => {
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
  await serviceRequest.populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name phone' } });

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
    .populate('customer', 'name phone')
    .populate({ path: 'mechanic', select: 'user rating specialties', populate: { path: 'user', select: 'name phone location' } })
    .populate({
      path: 'bids.mechanic',
      populate: {
        path: 'user',
        select: 'name phone avatar location'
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

  res.json({ serviceRequest });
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

  serviceRequest.status = 'cancelled';
  serviceRequest.cancellationReason = req.body.reason || 'No reason provided';
  await serviceRequest.save();

  const io = req.app.get('io');
  if (io) {
    const payload = { serviceRequestId: serviceRequest._id, status: 'cancelled', timestamp: new Date() };
    io.to(`user-${serviceRequest.customer}`).emit('service-status-updated', payload);
    if (serviceRequest.mechanic) io.to(`mechanic-${serviceRequest.mechanic}`).emit('service-status-updated', payload);
  }

  res.json({
    message: 'Service request cancelled successfully',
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
  const { status, finalPrice } = req.body;

  const mechanicId = await findMechanicIdForUser(req.user);
  if (!mechanicId) {
    return res.status(404).json({ message: 'Mechanic profile not found' });
  }

  // Only the assigned mechanic can move the job along.
  const serviceRequest = await ServiceRequest.findOne({ _id: req.params.serviceId, mechanic: mechanicId });
  if (!serviceRequest) {
    return res.status(404).json({ message: 'Service request not found' });
  }

  const error = await applyStatusChange(serviceRequest, status, { finalPrice });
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
    .withMessage('Comment cannot exceed 500 characters')
], validate, verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const { rating, comment } = req.body;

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
    createdAt: new Date()
  });
  mechanic.updateRating();
  await mechanic.save();

  res.json({
    message: 'Service rated successfully',
    rating: {
      rating: serviceRequest.rating.customerRating,
      comment: serviceRequest.rating.customerComment
    }
  });
}));

module.exports = router;
