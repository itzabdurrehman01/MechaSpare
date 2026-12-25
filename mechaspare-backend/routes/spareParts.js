const express = require('express');
const { body, query } = require('express-validator');
const { verifyToken, authorize, optionalAuth } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const SparePart = require('../models/SparePart');
const User = require('../models/User');
const StockAlert = require('../models/StockAlert');

const router = express.Router();

// Spare part validation
const sparePartValidation = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Part name must be between 2 and 100 characters'),
  body('partNumber')
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage('Part number must be between 3 and 50 characters'),
  body('category')
    .isIn(['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'Tyres', 'Body', 'Interior', 'Exterior'])
    .withMessage('Invalid category'),
  body('brand')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Brand must be between 2 and 50 characters'),
  body('company')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Company must be between 2 and 50 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 1000 })
    .withMessage('Description must be between 10 and 1000 characters'),
  body('price')
    .isFloat({ min: 0 })
    .withMessage('Price must be a positive number'),
  body('stock')
    .isInt({ min: 0 })
    .withMessage('Stock must be a non-negative integer')
];

// @route   GET /api/spare-parts
// @desc    Get all spare parts with filtering and pagination
// @access  Public
router.get('/', [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('category')
    .optional()
    .isIn(['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'Tyres', 'Body', 'Interior', 'Exterior'])
    .withMessage('Invalid category'),
  query('company')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Company filter must be between 1 and 50 characters'),
  query('brand')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Brand filter must be between 1 and 50 characters'),
  query('minPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Min price must be a positive number'),
  query('maxPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Max price must be a positive number'),
  query('sortBy')
    .optional()
    .isIn(['name', 'price', 'rating', 'createdAt'])
    .withMessage('Invalid sort field'),
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc'),
  query('search')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Search term must be between 1 and 100 characters')
], validate, optionalAuth, asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    category,
    brand,
    company,
    minPrice,
    maxPrice,
    sortBy = 'createdAt',
    sortOrder = 'desc',
    search
  } = req.query;

  // Build query
  const query = { isActive: true };

  if (category) query.category = category;
  const escapeRegex = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (brand) query.brand = new RegExp(escapeRegex(brand), 'i');
  if (company) query.company = new RegExp(`^${escapeRegex(company)}$`, 'i');
  if (minPrice || maxPrice) {
    query.price = {};
    if (minPrice) query.price.$gte = parseFloat(minPrice);
    if (maxPrice) query.price.$lte = parseFloat(maxPrice);
  }

  // Text search
  if (search) {
    query.$text = { $search: search };
  }

  // Build sort object
  const sort = {};
  // rating is stored as {average, count}; sort on the average.
  sort[sortBy === 'rating' ? 'rating.average' : sortBy] = sortOrder === 'asc' ? 1 : -1;

  // Execute query with pagination
  const spareParts = await SparePart.find(query)
    .sort(sort)
    .limit(limit * 1)
    .skip((page - 1) * limit)
    .select('-reviews -specifications -compatibility -seo');

  const total = await SparePart.countDocuments(query);

  res.json({
    spareParts,
    pagination: {
      current: parseInt(page),
      pages: Math.ceil(total / limit),
      total,
      limit: parseInt(limit)
    }
  });
}));

// @route   GET /api/spare-parts/:id
// @desc    Get single spare part by ID
// @access  Public
router.get('/:id([0-9a-fA-F]{24})', asyncHandler(async (req, res) => {
  const sparePart = await SparePart.findById(req.params.id)
    .populate('reviews.user', 'name avatar');

  if (!sparePart) {
    return res.status(404).json({ message: 'Spare part not found' });
  }

  if (!sparePart.isActive) {
    return res.status(404).json({ message: 'Spare part not available' });
  }

  res.json({ sparePart });
}));

// @route   POST /api/spare-parts
// @desc    Create new spare part
// @access  Private (Admin only)
router.post('/', sparePartValidation, validate, verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const sparePart = new SparePart(req.body);
  await sparePart.save();
  require('../middleware/cacheResponse').clearPartsCache();

  res.status(201).json({
    message: 'Spare part created successfully',
    sparePart
  });
}));

// @route   PUT /api/spare-parts/:id
// @desc    Update spare part
// @access  Private (Admin only)
router.put('/:id([0-9a-fA-F]{24})', sparePartValidation, validate, verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const sparePart = await SparePart.findByIdAndUpdate(
    req.params.id,
    req.body,
    { returnDocument: 'after', runValidators: true }
  );
    require('../middleware/cacheResponse').clearPartsCache();

  if (!sparePart) {
    return res.status(404).json({ message: 'Spare part not found' });
  }

  if (sparePart.stock > 0) require('../utils/stockAlerts').stockAdded([sparePart._id]);

  res.json({
    message: 'Spare part updated successfully',
    sparePart
  });
}));

// @route   DELETE /api/spare-parts/:id
// @desc    Delete spare part
// @access  Private (Admin only)
router.delete('/:id([0-9a-fA-F]{24})', verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const sparePart = await SparePart.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { returnDocument: 'after' }
  );
    require('../middleware/cacheResponse').clearPartsCache();

  if (!sparePart) {
    return res.status(404).json({ message: 'Spare part not found' });
  }

  res.json({
    message: 'Spare part deactivated successfully',
    sparePart
  });
}));

// @route   GET/POST/DELETE /api/spare-parts/:id/alert
// @desc    "Tell me when it's back in stock"
router.get('/:id([0-9a-fA-F]{24})/alert', verifyToken, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store').json({ on: !!(await StockAlert.exists({ user: req.user._id, part: req.params.id })) });
}));
router.post('/:id([0-9a-fA-F]{24})/alert', verifyToken, asyncHandler(async (req, res) => {
  const part = await SparePart.findOne({ _id: req.params.id, isActive: true }).select('stock').lean();
  if (!part) return res.status(404).json({ message: 'Spare part not found' });
  if (part.stock > 0) return res.status(400).json({ message: 'It’s back in stock. You can order it now.' });
  const mine = { user: req.user._id, part: part._id };
  if (await StockAlert.countDocuments({ user: req.user._id }) >= 50) return res.status(400).json({ message: 'You’re already waiting for 50 parts' });
  await StockAlert.updateOne(mine, { $setOnInsert: mine }, { upsert: true }).catch((err) => { if (err.code !== 11000) throw err; });
  return res.status(201).json({ on: true });
}));
router.delete('/:id([0-9a-fA-F]{24})/alert', verifyToken, asyncHandler(async (req, res) => {
  await StockAlert.deleteOne({ user: req.user._id, part: req.params.id });
  res.json({ on: false });
}));

// @route   POST /api/spare-parts/:id/reviews
// @desc    Add review to spare part
// @access  Private (Customer only)
router.post('/:id([0-9a-fA-F]{24})/reviews', [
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

  const sparePart = await SparePart.findById(req.params.id);
  if (!sparePart) {
    return res.status(404).json({ message: 'Spare part not found' });
  }

  // Check if user already reviewed this part
  const existingReview = sparePart.reviews.find(
    review => review.user.toString() === req.user._id.toString()
  );

  if (existingReview) {
    return res.status(400).json({ message: 'You have already reviewed this part' });
  }

  // A review counts as verified when the reviewer has ordered this part.
  const Order = require('../models/Order');
  const bought = await Order.exists({ user: req.user._id, 'items.part': sparePart._id, status: { $ne: 'cancelled' } });

  sparePart.reviews.push({
    user: req.user._id,
    rating,
    comment,
    verifiedPurchase: !!bought,
    createdAt: new Date()
  });

  // Fold the new rating into the running average (keeps ratings imported with the catalogue).
  const count = sparePart.rating?.count || 0;
  const avg = sparePart.rating?.average || 0;
  sparePart.rating = {
    average: Math.round(((avg * count + Number(rating)) / (count + 1)) * 10) / 10,
    count: count + 1
  };
  await sparePart.save();

  // Populate the new review
  await sparePart.populate('reviews.user', 'name avatar');

  res.status(201).json({
    message: 'Review added successfully',
    review: sparePart.reviews[sparePart.reviews.length - 1]
  });
}));

// @route   GET /api/spare-parts/categories/list
// @desc    Get list of all categories
// @access  Public
router.get('/categories/list', asyncHandler(async (req, res) => {
  const categories = await SparePart.distinct('category', { isActive: true });
  res.json({ categories });
}));

// @route   GET /api/spare-parts/brands/list
// @desc    Get list of all brands
// @access  Public
router.get('/brands/list', asyncHandler(async (req, res) => {
  const brands = await SparePart.distinct('brand', { isActive: true });
  res.json({ brands });
}));

// @route   GET /api/spare-parts/featured
// @desc    Get featured spare parts
// @access  Public
router.get('/featured', asyncHandler(async (req, res) => {
  const featuredParts = await SparePart.find({
    isActive: true,
    isFeatured: true
  })
  .sort({ 'rating.average': -1, createdAt: -1 })
  .limit(10)
  .select('-reviews -specifications -compatibility -seo');

  res.json({ spareParts: featuredParts });
}));

// @route   GET /api/spare-parts/low-stock
// @desc    Get low stock spare parts
// @access  Private (Admin only)
router.get('/admin/low-stock', verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const lowStockParts = await SparePart.find({
    isActive: true,
    $expr: { $lte: ['$stock', '$minStock'] }
  })
  .sort({ stock: 1 })
  .select('name partNumber stock minStock price');

  res.json({ spareParts: lowStockParts });
}));

module.exports = router;
