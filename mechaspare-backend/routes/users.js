const express = require('express');
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const User = require('../models/User');
const { LANGUAGES } = require('../utils/messages');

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
  if (phone && phone !== req.user.phone) {
    updateData.phone = phone;
    // A new number has to be confirmed again.
    updateData.phoneVerified = false;
    updateData.phoneVerifiedAt = null;
  }
  if (location) {
    updateData.location = {
      ...req.user.location,
      ...location
    };
  }
  if (preferences) {
    updateData.preferences = {
      ...req.user.toObject().preferences,
      ...preferences
    };
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    updateData,
    { returnDocument: 'after', runValidators: true }
  );

  res.json({
    message: 'Profile updated successfully',
    user
  });
}));

// @route   PUT /api/users/language  { language }
// @desc    The language of this person's notifications and emails
// @access  Private
router.put('/language', verifyToken, [body('language').isIn(LANGUAGES)], validate, asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $set: { 'preferences.language': req.body.language } });
  res.json({ language: req.body.language });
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
    { returnDocument: 'after', runValidators: true }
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
  const { avatarUrl } = req.body;
  // Only a photo this person uploaded themselves (POST /api/uploads/avatar).
  const storage = require('../services/storage');
  if (!storage.isOurPublicUrl(avatarUrl, 'avatars', req.user._id)) {
    return res.status(400).json({ message: 'Upload photos through MechaSpare' });
  }
  if (storage.isOurPublicUrl(req.user.avatar, 'avatars', req.user._id)) storage.removeUrl(req.user.avatar);

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { avatar: avatarUrl },
    { returnDocument: 'after' }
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
    .populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: process.env.MASK_PHONE_NUMBERS === 'false' ? 'name phone' : 'name' } })
    .sort({ createdAt: -1 })
    .limit(50);

  res.json({ services });
}));

// @route   DELETE /api/users/account
// @desc    Deactivate user account
// @access  Private
router.delete('/account', verifyToken, asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { isActive: false, $unset: { emergencyContact: 1, trustedContacts: 1 } });
  
  res.json({ message: 'Account deactivated successfully' });
}));

// ---------- Saved places ----------

// @route   GET /api/users/places
router.get('/places', verifyToken, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('savedPlaces').lean();
  res.json({ places: user?.savedPlaces || [] });
}));

// @route   POST /api/users/places   { label, address, city, province, coordinates:[lat,lng] }
router.post('/places', verifyToken, [
  body('label').trim().isLength({ min: 1, max: 30 }).withMessage('Name the place, e.g. Home'),
  body('address').optional().trim().isLength({ max: 200 }),
  body('coordinates').isArray({ min: 2, max: 2 }),
  body('coordinates.0').isFloat({ min: -90, max: 90 }),
  body('coordinates.1').isFloat({ min: -180, max: 180 })
], validate, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('savedPlaces');
  const label = req.body.label.trim();
  const place = { label, address: req.body.address, city: req.body.city, province: req.body.province, coordinates: req.body.coordinates.map(Number) };
  // Same name replaces the old one ("Home" moved).
  user.savedPlaces = user.savedPlaces.filter((p) => p.label.toLowerCase() !== label.toLowerCase());
  if (user.savedPlaces.length >= 10) return res.status(400).json({ message: 'You can save up to 10 places. Remove one first.' });
  user.savedPlaces.push(place);
  await user.save();
  res.status(201).json({ places: user.savedPlaces });
}));

// @route   DELETE /api/users/places/:placeId
router.delete('/places/:placeId', verifyToken, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('savedPlaces');
  user.savedPlaces = user.savedPlaces.filter((p) => String(p._id) !== req.params.placeId);
  await user.save();
  res.json({ places: user.savedPlaces });
}));

// ---------- Favourite mechanics ----------

const favouriteView = async (ids) => {
  const Mechanic = require('../models/Mechanic');
  const list = await Mechanic.find({ _id: { $in: ids } }).populate('user', 'name avatar').select('user rating completedJobs specialties').lean();
  return list.map((m) => ({
    _id: m._id,
    name: m.user?.name || 'Mechanic',
    avatar: m.user?.avatar,
    rating: Math.round((m.rating?.average || 0) * 10) / 10,
    completedJobs: m.completedJobs || 0,
    specialties: m.specialties || []
  }));
};

// @route   GET /api/users/favorites
router.get('/favorites', verifyToken, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('favoriteMechanics').lean();
  res.json({ favorites: await favouriteView(user?.favoriteMechanics || []) });
}));

// @route   POST /api/users/favorites/:mechanicId   (only mechanics who worked for you)
router.post('/favorites/:mechanicId', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const ServiceRequest = require('../models/ServiceRequest');
  if (!/^[a-f\d]{24}$/i.test(req.params.mechanicId)) return res.status(400).json({ message: 'Invalid mechanic' });
  const worked = await ServiceRequest.exists({ customer: req.user._id, mechanic: req.params.mechanicId, status: 'completed' });
  if (!worked) return res.status(400).json({ message: 'You can favourite mechanics who’ve done a job for you' });
  const user = await User.findByIdAndUpdate(req.user._id, { $addToSet: { favoriteMechanics: req.params.mechanicId } }, { returnDocument: 'after' }).select('favoriteMechanics');
  res.status(201).json({ favorites: user.favoriteMechanics });
}));

// @route   DELETE /api/users/favorites/:mechanicId
router.delete('/favorites/:mechanicId', verifyToken, asyncHandler(async (req, res) => {
  const user = await User.findByIdAndUpdate(req.user._id, { $pull: { favoriteMechanics: req.params.mechanicId } }, { returnDocument: 'after' }).select('favoriteMechanics');
  res.json({ favorites: user.favoriteMechanics });
}));

// ---------- Invite friends / credit ----------

// @route   GET /api/users/referral
router.get('/referral', verifyToken, authorize('customer'), asyncHandler(async (req, res) => {
  const { ensureReferralCode } = require('../utils/referrals');
  const Settings = require('../models/Settings');
  const code = await ensureReferralCode(req.user._id);
  const [me, invited, rewarded, settings] = await Promise.all([
    User.findById(req.user._id).select('credit').lean(),
    User.countDocuments({ referredBy: req.user._id }),
    User.countDocuments({ referredBy: req.user._id, referralRewarded: true }),
    Settings.current()
  ]);
  res.json({ code, path: `/auth?ref=${code}`, credit: me?.credit || 0, invited, rewarded, reward: settings.referralReward });
}));

module.exports = router;
