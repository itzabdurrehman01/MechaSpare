// routes/returns.js
// Customers ask to send parts back; admins accept or refuse, then refund once the parts arrive.
const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const PartReturn = require('../models/PartReturn');
const Order = require('../models/Order');
const SparePart = require('../models/SparePart');
const Settings = require('../models/Settings');
const { returnUntil, leftToReturn, refundFor, alreadyFitted, tellCustomer, refOf, pkr } = require('../utils/partReturns');
const { refund } = require('../utils/refunds');

const router = express.Router();
const REASONS = { doesnt_fit: 'It doesn’t fit', wrong_part: 'Wrong part sent', damaged: 'Damaged or faulty' };
const told = (doc) => tellCustomer(doc).catch((err) => console.error(`Return notice failed: ${err.message}`));

// @route   POST /api/returns  { order, items: [{ part, quantity }], reason, details, images, notInstalled }
router.post('/', verifyToken, authorize('customer'), [
  body('order').isMongoId(),
  body('items').isArray({ min: 1, max: 50 }).withMessage('Choose what you want to send back'),
  body('items.*.part').isMongoId(),
  body('items.*.quantity').isInt({ min: 1 }).toInt(),
  body('reason').isIn(Object.keys(REASONS)).withMessage('Choose why you’re sending it back'),
  body('details').optional({ values: 'falsy' }).isString().trim().isLength({ max: 1000 }),
  body('images').optional().isArray({ max: 4 }).withMessage('Add up to 4 photos'),
  body('images.*').custom((v) => require('../services/storage').isOurPublicUrl(v, 'requests')).withMessage('Upload photos through MechaSpare')
], validate, asyncHandler(async (req, res) => {
  const { reason, details, images = [] } = req.body;
  const order = await Order.findOne({ _id: req.body.order, user: req.user._id }).lean();
  if (!order) return res.status(404).json({ message: 'Order not found' });

  const until = returnUntil(order, (await Settings.current()).returnDays);
  if (!until) return res.status(400).json({ message: 'This order can’t be returned' });
  if (until < new Date()) return res.status(400).json({ message: 'The time to return this order has passed' });
  if (reason === 'doesnt_fit' && (req.body.notInstalled !== true || await alreadyFitted(order))) {
    return res.status(400).json({ message: 'Parts that were already installed can’t be returned' });
  }
  if (reason === 'damaged' && !images.length) return res.status(400).json({ message: 'Add a photo that shows the damage' });

  const returns = await PartReturn.find({ order: order._id }).lean();
  if (returns.some((r) => r.open)) return res.status(400).json({ message: 'You already asked to return parts from this order' });
  const left = leftToReturn(order, returns);
  const asked = {};
  req.body.items.forEach((i) => { asked[i.part] = (asked[i.part] || 0) + i.quantity; });
  if (Object.entries(asked).some(([part, n]) => !(n <= left[part]))) return res.status(400).json({ message: 'You can’t return more than you bought' });

  const items = Object.entries(asked).map(([part, quantity]) => {
    const { name, price } = order.items.find((i) => String(i.part) === part);
    return { part, name, price, quantity };
  });
  const wholeOrder = order.items.every((i) => asked[String(i.part)] >= i.quantity);
  let doc;
  try {
    doc = await PartReturn.create({ order: order._id, user: req.user._id, items, reason, details, images, suggestedRefund: refundFor(order, items, reason, wholeOrder) });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'You already asked to return parts from this order' });
    throw err;
  }
  require('../utils/notifyAdmins').notifyAdmins({
    title: `Return asked for order ${refOf(order._id)}`,
    body: `${REASONS[reason]}: ${items.map((i) => `${i.quantity} x ${i.name}`).join(', ')}. Up to ${pkr(doc.suggestedRefund)}.`,
    url: '/admin/returns', tag: `return-${doc._id}`, button: 'See the return'
  }).catch((err) => console.error(`Return notice failed: ${err.message}`));
  return res.status(201).json({ return: doc });
}));

// @route   PUT /api/returns/:id/cancel   the customer keeps the parts after all
router.put('/:id/cancel', verifyToken, [param('id').isMongoId()], validate, asyncHandler(async (req, res) => {
  const doc = await PartReturn.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id, status: { $in: ['requested', 'approved'] }, open: true },
    { $set: { status: 'cancelled', open: false } }, { returnDocument: 'after' }
  );
  if (!doc) return res.status(400).json({ message: 'This return can’t be cancelled any more' });
  return res.json({ return: doc });
}));

router.use(verifyToken, authorize('admin'));

// @route   GET /api/returns?status=open|closed   admin
router.get('/', [query('status').optional().isIn(['open', 'closed'])], validate, asyncHandler(async (req, res) => {
  const returns = await PartReturn.find(req.query.status ? { open: req.query.status === 'open' } : {})
    .populate('user', 'name email phone').populate('order', 'total creditUsed refundedAmount paymentMethod paymentStatus deliveredAt createdAt items')
    .sort({ createdAt: req.query.status === 'closed' ? -1 : 1 }).limit(200).lean();
  res.json({ returns });
}));

// @route   PUT /api/returns/:id/decide  { accept, message }   admin
router.put('/:id/decide', [
  param('id').isMongoId(),
  body('accept').isBoolean({ strict: true }),
  body('message').isString().trim().isLength({ min: 5, max: 1000 }).withMessage('Write a message for the customer (at least 5 characters)')
], validate, asyncHandler(async (req, res) => {
  const { accept, message } = req.body;
  const doc = await PartReturn.findOneAndUpdate(
    { _id: req.params.id, status: 'requested' },
    { $set: { ...(accept ? { status: 'approved', instructions: message } : { status: 'refused', note: message, open: false }), decidedBy: req.user._id, decidedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!doc) return res.status(400).json({ message: 'This return was already answered' });
  told(doc);
  return res.json({ return: doc });
}));

// @route   PUT /api/returns/:id/refund  { amount, method, restock, note }   admin
// @desc    The parts are back: pay the customer and, if they can be sold again, put them in stock
router.put('/:id/refund', [
  param('id').isMongoId(),
  body('amount').isInt({ min: 1 }).withMessage('Enter how much to refund').toInt(),
  body('method').isIn(['original', 'credit']),
  body('restock').isBoolean({ strict: true }),
  body('note').optional({ values: 'falsy' }).isString().trim().isLength({ max: 1000 })
], validate, asyncHandler(async (req, res) => {
  const { amount, method, restock, note } = req.body;
  // Taking it first means two clicks, or two admins, can't refund it twice.
  const doc = await PartReturn.findOneAndUpdate(
    { _id: req.params.id, status: 'approved' }, { $set: { status: 'refunded', open: false } }, { returnDocument: 'after' }
  );
  if (!doc) return res.status(400).json({ message: 'This return isn’t waiting for a refund' });
  const undo = () => PartReturn.updateOne({ _id: doc._id }, { $set: { status: 'approved', open: true } });

  let r;
  try {
    r = await refund({ kind: 'order', ref: doc.order, amount, method, reason: `Return: ${REASONS[doc.reason]}`, adminId: req.user._id });
  } catch (err) { await undo(); throw err; }
  if (r.error) { await undo(); return res.status(400).json({ message: r.error }); }

  doc.refund = { amount: r.amount, method, note: r.note, at: new Date() };
  doc.note = note;
  doc.restocked = restock;
  await doc.save();
  if (restock) {
    await Promise.all(doc.items.map((i) => SparePart.updateOne({ _id: i.part }, { $inc: { stock: i.quantity } })));
    require('../utils/stockAlerts').stockAdded(doc.items.map((i) => i.part));
    require('../middleware/cacheResponse').clearPartsCache();
  }
  told(doc);
  return res.json({ return: doc, refundNote: r.note });
}));

module.exports = router;
