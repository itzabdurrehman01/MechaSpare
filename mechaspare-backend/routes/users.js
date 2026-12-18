const express = require('express');
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const User = require('../models/User');

const router = express.Router();

// Update profile validation
const updateProfileValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters'),
  body('phone')
    .optional()
    .matches(/^(\+92|0)?[0-9]{10}$/)
    .withMessage('Please provide a valid Pakistani phone number'),
  body('location.address')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Address cannot exceed 200 characters'),
  body('location.city')
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage('City name cannot exceed 50 characters'),
  body('location.province')
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Province name cannot exceed 50 characters')
];

// @route   GET /api/users/profile
// @desc    Get user profile
// @access  Private
router.get('/profile', verifyToken, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  res.json({ user });
}));

// @route   PUT /api/users/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', updateProfileValidation, validate, verifyToken, asyncHandler(async (req, res) => {
  const { name, phone, location, preferences } = req.body;
  
  const updateData = {};
  if (name) updateData.name = name;
  if (phone) updateData.phone = phone;
  if (location) {
    updateData.location = {
      ...req.user.location,
      ...location
    };
  }
  if (preferences) {
    updateData.preferences = {
      ...req.user.preferences,
      ...preferences
    };
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    updateData,
    { new: true, runValidators: true }
  );

  res.json({
    message: 'Profile updated successfully',
    user
  });
}));

// @route   PUT /api/users/location
// @desc    Update user location
// @access  Private
router.put('/location', [
  body('coordinates')
    .isArray({ min: 2, max: 2 })
    .withMessage('Coordinates must be an array of 2 numbers [lat, lng]'),
  body('coordinates.*')
    .isNumeric()
    .withMessage('Coordinates must be numbers'),
  body('address')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Address cannot exceed 200 characters')
], validate, verifyToken, asyncHandler(async (req, res) => {
  const { coordinates, address, city, province } = req.body;

  const location = {
    type: 'Point',
    coordinates: [coordinates[0], coordinates[1]],
    address,
    city,
    province
  };

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { location },
    { new: true, runValidators: true }
  );

  res.json({
    message: 'Location updated successfully',
    location: user.location
  });
}));

// @route   POST /api/users/upload-avatar
// @desc    Upload user avatar
// @access  Private
router.post('/upload-avatar', verifyToken, asyncHandler(async (req, res) => {
  // This would typically use multer and cloudinary
  // For now, we'll just accept a URL
  const { avatarUrl } = req.body;
  
  if (!avatarUrl) {
    return res.status(400).json({ message: 'Avatar URL is required' });
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { avatar: avatarUrl },
    { new: true }
  );

  res.json({
    message: 'Avatar updated successfully',
    avatar: user.avatar
  });
}));

// @route   GET /api/users/service-history
// @desc    Get user's service history
// @access  Private (Customer only)
router.get('/service-history', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const ServiceRequest = require('../models/ServiceRequest');
  
  const services = await ServiceRequest.find({ customer: req.user._id })
    .populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name phone' } })
    .sort({ createdAt: -1 })
    .limit(50);

  res.json({ services });
}));

// @route   DELETE /api/users/account
// @desc    Deactivate user account
// @access  Private
router.delete('/account', verifyToken, asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { isActive: false });
  
  res.json({ message: 'Account deactivated successfully' });
}));

module.exports = router;
