const express = require('express');
const { body, param } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Cart = require('../models/Cart');
const SparePart = require('../models/SparePart');

const router = express.Router();

async function getOrCreateCart(userId) {
  let cart = await Cart.findOne({ user: userId });
  if (!cart) {
    cart = await Cart.create({ user: userId, items: [] });
  }
  return cart;
}

router.get('/', verifyToken, asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  res.json({ cart });
}));

router.post('/items', verifyToken, [
  body('partId').isMongoId().withMessage('Invalid part id'),
  body('quantity').optional().isInt({ min: 1 }).withMessage('Quantity must be >= 1')
], validate, asyncHandler(async (req, res) => {
  const { partId, quantity = 1 } = req.body;
  const part = await SparePart.findOne({ _id: partId, isActive: true });
  if (!part) return res.status(404).json({ message: 'Part not found' });

  const cart = await getOrCreateCart(req.user._id);
  const idx = cart.items.findIndex(i => String(i.part) === String(part._id));
  const newQty = (idx >= 0 ? cart.items[idx].quantity : 0) + Number(quantity);
  if (newQty > part.stock) {
    return res.status(400).json({ message: `Only ${part.stock} of ${part.name} in stock` });
  }
  if (idx >= 0) {
    cart.items[idx].quantity = newQty;
    cart.items[idx].price = part.price; // keep price current
  } else {
    cart.items.push({ part: part._id, name: part.name, price: part.price, quantity, image: part.images?.[0]?.url });
  }
  await cart.save();
  res.status(201).json({ message: 'Item added', cart });
}));

router.put('/items/:partId', verifyToken, [
  param('partId').isMongoId(),
  body('quantity').isInt({ min: 1 }).withMessage('Quantity must be >= 1')
], validate, asyncHandler(async (req, res) => {
  const { partId } = req.params;
  const { quantity } = req.body;
  const cart = await getOrCreateCart(req.user._id);
  const idx = cart.items.findIndex(i => String(i.part) === String(partId));
  if (idx < 0) return res.status(404).json({ message: 'Item not in cart' });
  const part = await SparePart.findById(partId).select('stock name price');
  if (part && quantity > part.stock) {
    return res.status(400).json({ message: `Only ${part.stock} of ${part.name} in stock` });
  }
  cart.items[idx].quantity = quantity;
  if (part) cart.items[idx].price = part.price;
  await cart.save();
  res.json({ message: 'Quantity updated', cart });
}));

router.delete('/items/:partId', verifyToken, [param('partId').isMongoId()], validate, asyncHandler(async (req, res) => {
  const { partId } = req.params;
  const cart = await getOrCreateCart(req.user._id);
  cart.items = cart.items.filter(i => String(i.part) !== String(partId));
  await cart.save();
  res.json({ message: 'Item removed', cart });
}));

router.delete('/', verifyToken, asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  cart.items = [];
  await cart.save();
  res.json({ message: 'Cart cleared', cart });
}));

module.exports = router;







