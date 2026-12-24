const express = require('express');
const { body, param } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Order = require('../models/Order');
const SparePart = require('../models/SparePart');
const Cart = require('../models/Cart');
const Settings = require('../models/Settings');
const Promo = require('../models/Promo');
const User = require('../models/User');

const router = express.Router();
const { TRANSFER_WINDOW_MS } = require('../utils/transfers');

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
  body('fitting').optional().isBoolean(),
  body('promoCode').optional({ values: 'falsy' }).trim().isLength({ max: 20 }),
  body('useCredit').optional().isBoolean(),
  body('paymentMethod').optional().isIn(['cod', 'transfer', 'jazzcash', 'easypaisa', 'card', 'sandbox']).withMessage('Unknown payment method'),
  ...addressValidation
], validate, asyncHandler(async (req, res) => {
  const { items, shippingAddress, notes } = req.body;
  const paymentMethod = req.body.paymentMethod || 'cod';
  if (paymentMethod === 'transfer' && !(await Settings.current()).transferAccounts?.length) {
    return res.status(400).json({ message: 'Paying by transfer isn’t available right now. Choose another way to pay.' });
  }

  // Fetch items to compute pricing and validate availability
  const partIds = items.map(i => i.part);
  const parts = await SparePart.find({ _id: { $in: partIds }, isActive: true });
  const partMap = new Map(parts.map(p => [String(p._id), p]));

  for (const i of items) {
    const p = partMap.get(String(i.part));
    if (!p) {
      return res.status(400).json({ message: 'One or more items are invalid or unavailable' });
    }
    if (p.stock < i.quantity) {
      return res.status(400).json({ message: `Only ${p.stock} of ${p.name} left in stock` });
    }
  }

  // Promo code, checked before any stock is reserved (the checkout preview is only a hint).
  let promo = null;
  let promoDiscount = 0;
  if (req.body.promoCode) {
    const preSubtotal = items.reduce((sum, i) => sum + partMap.get(String(i.part)).price * i.quantity, 0);
    const result = await Promo.evaluate(req.body.promoCode, req.user._id, preSubtotal);
    if (result.error) return res.status(400).json({ message: result.error });
    promo = result.promo;
    promoDiscount = result.discount;
  }

  // Reserve stock atomically so two orders can't oversell the same part.
  const reserved = [];
  for (const i of items) {
    const ok = await SparePart.updateOne(
      { _id: i.part, stock: { $gte: i.quantity } },
      { $inc: { stock: -i.quantity } }
    );
    if (ok.modifiedCount !== 1) {
      await Promise.all(reserved.map((r) => SparePart.updateOne({ _id: r.part }, { $inc: { stock: r.quantity } })));
      return res.status(409).json({ message: 'Stock changed while ordering. Please review your cart.' });
    }
    reserved.push(i);
  }

  const orderItems = items.map(i => {
    const p = partMap.get(String(i.part));
    return {
      part: p._id,
      name: p.name,
      price: p.price,
      quantity: i.quantity,
      image: p.images?.[0]?.url
    };
  });

  const subtotal = orderItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const settings = await Settings.current();
  const shippingFee = subtotal > 0 && !(settings.freeShippingOver > 0 && subtotal >= settings.freeShippingOver) ? settings.shippingFee : 0;

  // MechaSpare credit, taken atomically so it can't be spent twice.
  let creditUsed = 0;
  if (req.body.useCredit) {
    const me = await User.findById(req.user._id).select('credit').lean();
    const want = Math.min(me?.credit || 0, subtotal + shippingFee - promoDiscount);
    if (want > 0) {
      const took = await User.updateOne({ _id: req.user._id, credit: { $gte: want } }, { $inc: { credit: -want } });
      if (took.modifiedCount) creditUsed = want;
    }
  }

  const discount = promoDiscount + creditUsed;
  const total = Math.max(0, subtotal + shippingFee - discount);

  const order = await Order.create({
    user: req.user._id,
    items: orderItems,
    subtotal,
    shippingFee,
    discount,
    total,
    shippingAddress,
    notes,
    paymentMethod,
    ...(paymentMethod === 'transfer' ? { transfer: { dueAt: new Date(Date.now() + TRANSFER_WINDOW_MS) } } : {}),
    fitting: { requested: req.body.fitting === true },
    promoCode: promo?.code,
    promoDiscount,
    creditUsed,
    // Fully covered by credit/promo: nothing left to pay.
    ...(total === 0 ? { paymentStatus: 'paid' } : {})
  });
  if (promo) await Promo.updateOne({ _id: promo._id }, { $inc: { usedCount: 1 }, $push: { usedBy: { user: req.user._id, order: order._id } } });

  await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } });
  require('../middleware/cacheResponse').clearPartsCache();

  res.status(201).json({ message: 'Order created', order });
}));

router.get('/', verifyToken, asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({ orders });
}));

// @route   GET /api/orders/transfer-accounts
// @desc    Where to send a transfer (signed-in customers only)
router.get('/transfer-accounts', verifyToken, asyncHandler(async (req, res) => {
  res.json({ accounts: (await Settings.current()).transferAccounts || [] });
}));

// @route   POST /api/orders/:id/transfer  { reference }
// @desc    The customer sent the money; an admin checks it before shipping
router.post('/:id/transfer', verifyToken, [
  param('id').isMongoId(),
  body('reference').isString().trim().isLength({ min: 4, max: 60 }).withMessage('Enter the transaction ID from your receipt')
], validate, asyncHandler(async (req, res) => {
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id, paymentMethod: 'transfer', paymentStatus: 'pending', orderStatus: { $ne: 'cancelled' } },
    { $set: { 'transfer.reference': req.body.reference, 'transfer.sentAt': new Date() } },
    { returnDocument: 'after' }
  );
  if (!order) return res.status(400).json({ message: 'This order isn’t waiting for a transfer' });
  require('../utils/transfers').tellAdmins(order).catch((err) => console.error(`Transfer notice failed: ${err.message}`));
  return res.json({ order });
}));

router.get('/:id', verifyToken, asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) return res.status(404).json({ message: 'Order not found' });
  res.json({ order });
}));

module.exports = router;







