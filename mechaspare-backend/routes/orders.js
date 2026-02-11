const express = require('express');
const { body } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Order = require('../models/Order');
const SparePart = require('../models/SparePart');

const router = express.Router();

const addressValidation = [
  body('shippingAddress.fullName').isLength({ min: 2 }).withMessage('Full name is required'),
  body('shippingAddress.phone').matches(/^(\+92|0)?[0-9]{10}$/).withMessage('Valid phone is required'),
  body('shippingAddress.addressLine1').isLength({ min: 3 }).withMessage('Address is required'),
  body('shippingAddress.city').notEmpty().withMessage('City is required'),
  body('shippingAddress.province').notEmpty().withMessage('Province is required')
];

router.post('/', verifyToken, [
  body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
  body('items.*.part').isMongoId().withMessage('Invalid part id'),
  body('items.*.quantity').isInt({ min: 1 }).withMessage('Quantity must be >= 1'),
  ...addressValidation
], validate, asyncHandler(async (req, res) => {
  const { items, shippingAddress, notes } = req.body;

  // Fetch items to compute pricing and validate availability
  const partIds = items.map(i => i.part);
  const parts = await SparePart.find({ _id: { $in: partIds }, isActive: true });
  const partMap = new Map(parts.map(p => [String(p._id), p]));

  const orderItems = items.map(i => {
    const p = partMap.get(String(i.part));
    if (!p) throw new Error('One or more items are invalid or unavailable');
    return {
      part: p._id,
      name: p.name,
      price: p.price,
      quantity: i.quantity,
      image: p.images?.[0]
    };
  });

  const subtotal = orderItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const shippingFee = 0;
  const discount = 0;
  const total = subtotal + shippingFee - discount;

  const order = await Order.create({
    user: req.user._id,
    items: orderItems,
    subtotal,
    shippingFee,
    discount,
    total,
    shippingAddress,
    notes
  });

  res.status(201).json({ message: 'Order created', order });
}));

router.get('/', verifyToken, asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({ orders });
}));

router.get('/:id', verifyToken, asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) return res.status(404).json({ message: 'Order not found' });
  res.json({ order });
}));

module.exports = router;







