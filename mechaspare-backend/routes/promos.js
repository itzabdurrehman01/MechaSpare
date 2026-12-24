// routes/promos.js
// Customers check a code at checkout; admins create and manage codes.
const express = require('express');
const { body, param } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Promo = require('../models/Promo');

const router = express.Router();

// @route   POST /api/promos/check  { code, subtotal }
router.post('/check', verifyToken, [
  body('code').trim().isLength({ min: 3, max: 20 }),
  body('subtotal').isFloat({ min: 0 })
], validate, asyncHandler(async (req, res) => {
  const r = await Promo.evaluate(req.body.code, req.user._id, Number(req.body.subtotal));
  if (r.error) return res.status(400).json({ message: r.error });
  res.json({ code: r.promo.code, discount: r.discount, description: r.promo.description });
}));

const promoBody = [
  body('code').trim().toUpperCase().matches(/^[A-Z0-9-]{3,20}$/).withMessage('Codes are 3-20 letters, numbers or dashes'),
  body('type').isIn(['percent', 'fixed']),
  body('value').isFloat({ min: 1 }).custom((v, { req }) => (req.body.type === 'percent' && v > 90 ? Promise.reject(new Error('Percent codes go up to 90%')) : true)),
  body('description').optional().trim().isLength({ max: 120 }),
  body('maxDiscount').optional({ values: 'falsy' }).isFloat({ min: 0 }),
  body('minOrder').optional({ values: 'falsy' }).isFloat({ min: 0 }),
  body('usageLimit').optional({ values: 'falsy' }).isInt({ min: 1 }),
  body('perUserLimit').optional({ values: 'falsy' }).isInt({ min: 1, max: 100 }),
  body('expiresAt').optional({ values: 'falsy' }).isISO8601(),
  body('active').optional().isBoolean()
];
const pick = (b) => ({
  code: b.code, type: b.type, value: Number(b.value), description: b.description,
  maxDiscount: b.maxDiscount ? Number(b.maxDiscount) : undefined, minOrder: Number(b.minOrder || 0),
  usageLimit: b.usageLimit ? Number(b.usageLimit) : undefined, perUserLimit: Number(b.perUserLimit || 1),
  expiresAt: b.expiresAt ? new Date(b.expiresAt) : undefined, active: b.active !== false
});

// Admin
router.get('/', verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const promos = await Promo.find().select('-usedBy').sort({ createdAt: -1 }).lean();
  res.json({ promos });
}));
router.post('/', verifyToken, authorize('admin'), promoBody, validate, asyncHandler(async (req, res) => {
  if (await Promo.exists({ code: req.body.code })) return res.status(400).json({ message: 'That code already exists' });
  const promo = await Promo.create({ ...pick(req.body), createdBy: req.user._id });
  res.status(201).json({ promo });
}));
router.put('/:id', verifyToken, authorize('admin'), [param('id').isMongoId(), body('active').isBoolean()], validate, asyncHandler(async (req, res) => {
  const promo = await Promo.findByIdAndUpdate(req.params.id, { $set: { active: req.body.active } }, { returnDocument: 'after' }).select('-usedBy');
  if (!promo) return res.status(404).json({ message: 'Code not found' });
  res.json({ promo });
}));

module.exports = router;
