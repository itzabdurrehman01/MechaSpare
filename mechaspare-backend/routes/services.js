const express = require('express');
const { body } = require('express-validator');
const { verifyToken, authorize, optionalAuth } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const ServiceRequest = require('../models/ServiceRequest');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');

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
  const serviceData = {
    ...req.body,
    customer: req.user._id,
    status: req.body.mechanic ? 'assigned' : 'pending'
  };

  if (req.body.mechanic) {
    serviceData.pricing = {
      ...serviceData.pricing,
      mechanicPrice: serviceData.pricing.finalPrice
    };
  }

  const serviceRequest = new ServiceRequest(serviceData);
  await serviceRequest.save();

  // Populate customer data for response
  await serviceRequest.populate('customer', 'name phone');
  
  // If mechanic is assigned, populate mechanic data and notify
  if (serviceRequest.mechanic) {
    await serviceRequest.populate('mechanic', 'user');
    await serviceRequest.populate('mechanic.user', 'name phone');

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
      calculateDistance(location.coordinates, mechanic.user.location.coordinates) : 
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

  const mechanic = await Mechanic.findById(mechanicId);
  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic not found' });
  }

  // Update service request
  serviceRequest.mechanic = mechanicId;
  serviceRequest.status = 'assigned';
  serviceRequest.pricing.finalPrice = finalPrice;
  serviceRequest.pricing.mechanicPrice = finalPrice;
  await serviceRequest.save();

  // Populate mechanic data
  await serviceRequest.populate('mechanic', 'user');
  await serviceRequest.populate('mechanic.user', 'name phone');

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
    .populate('mechanic', 'user')
    .populate('mechanic.user', 'name phone')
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

  // Check if user has access to this service request
  const isCustomer = req.user.role === 'customer' && serviceRequest.customer._id.toString() === req.user._id;
  const isMechanic = req.user.role === 'mechanic' && serviceRequest.mechanic && serviceRequest.mechanic.user._id.toString() === req.user._id;

  if (!isCustomer && !isMechanic) {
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

  // Check if user has permission to cancel
  const isCustomer = req.user.role === 'customer' && serviceRequest.customer.toString() === req.user._id;
  const isMechanic = req.user.role === 'mechanic' && serviceRequest.mechanic && serviceRequest.mechanic.toString() === req.user._id;

  if (!isCustomer && !isMechanic) {
    return res.status(403).json({ message: 'Access denied' });
  }

  // Check if cancellation is allowed
  if (['completed', 'cancelled'].includes(serviceRequest.status)) {
    return res.status(400).json({ message: 'Service request cannot be cancelled' });
  }

  serviceRequest.status = 'cancelled';
  serviceRequest.cancellationReason = req.body.reason || 'No reason provided';
  await serviceRequest.save();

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
  const serviceRequest = await ServiceRequest.findOne({
    _id: req.params.serviceId,
    mechanic: { $exists: true } // Ensure mechanic is assigned
  }).populate('mechanic');

  if (!serviceRequest) {
    return res.status(404).json({ message: 'Service request not found' });
  }

  // Verify mechanic owns this request
  if (serviceRequest.mechanic._id.toString() !== req.mechanic._id.toString() && 
      serviceRequest.mechanic.user.toString() !== req.user._id.toString()) {
     // Check if req.mechanic is set (it might not be if verifyToken only sets req.user)
     // Usually authorize('mechanic') should ensure we have mechanic context, 
     // but let's be safe and check user ID against mechanic's user ID
     const Mechanic = require('../models/Mechanic');
     const mechanic = await Mechanic.findOne({ user: req.user._id });
     if (!mechanic || serviceRequest.mechanic._id.toString() !== mechanic._id.toString()) {
        return res.status(403).json({ message: 'Access denied' });
     }
  }

  // Validate status transition
  const validTransitions = {
    'assigned': ['on_the_way'],
    'on_the_way': ['arrived'],
    'arrived': ['in_progress'],
    'in_progress': ['completed']
  };

  const currentStatus = serviceRequest.status;
  // Allow re-sending same status or valid transition
  if (currentStatus !== status && (!validTransitions[currentStatus] || !validTransitions[currentStatus].includes(status))) {
    return res.status(400).json({ 
      message: `Invalid status transition from ${currentStatus} to ${status}` 
    });
  }

  serviceRequest.status = status;
  
  if (status === 'completed') {
    serviceRequest.completionTime = new Date();
    // Calculate duration
    if (serviceRequest.actualArrival) {
      const duration = (serviceRequest.completionTime - serviceRequest.actualArrival) / 1000 / 60; // minutes
      serviceRequest.duration = Math.round(duration);
    }

    // Update final price if provided
    if (finalPrice) {
      serviceRequest.pricing.finalPrice = finalPrice;
      serviceRequest.pricing.mechanicPrice = finalPrice;
    }

    // Update mechanic pending earnings
    // We need to fetch mechanic again to ensure we have the document methods/fields if not fully populated
    const Mechanic = require('../models/Mechanic');
    const mechanic = await Mechanic.findById(serviceRequest.mechanic._id);
    if (mechanic && serviceRequest.pricing.finalPrice) {
      mechanic.earnings.pending += serviceRequest.pricing.finalPrice;
      mechanic.completedJobs += 1;
      await mechanic.save();
    }
  } else if (status === 'arrived') {
    serviceRequest.actualArrival = new Date();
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

// Helper function to calculate distance between two coordinates
function calculateDistance(coord1, coord2) {
  const R = 6371; // Earth's radius in kilometers
  const dLat = (coord2[0] - coord1[0]) * Math.PI / 180;
  const dLon = (coord2[1] - coord1[1]) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(coord1[0] * Math.PI / 180) * Math.cos(coord2[0] * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

module.exports = router;
