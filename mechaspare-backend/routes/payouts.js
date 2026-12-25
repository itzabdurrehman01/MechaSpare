// routes/payouts.js
// Mechanics ask for the money customers paid online; an admin sends it and records the transfer.
const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const Payout = require('../models/Payout');
const { balanceFor } = require('../utils/payouts');
const push = require('../services/pushService');
const mailer = require('../services/mailer');
const { say, languageOf } = require('../utils/messages');

const router = express.Router();
router.use(verifyToken);
const pkr = (n) => `PKR ${Number(n).toLocaleString('en-US')}`;

const tellMechanic = async (payout, { title, lines }) => {
  const mechanic = await Mechanic.findById(payout.mechanic).populate('user', 'name email preferences.language').lean();
  if (!mechanic?.user) return;
  push.toUser(mechanic.user._id, { title, body: lines, url: '/mechanic/payouts', tag: `payout-${payout._id}` });
  mailer.sendQuietly({
    to: mechanic.user.email,
    ...mailer.letter(languageOf(mechanic.user), { heading: title, greeting: mechanic.user.name, lines: [lines], button: { label: say('See your payouts'), path: '/mechanic/payouts' } })
  });
};

// @route   GET /api/payouts/mine
// @desc    The mechanic's balance and payouts, newest first
router.get('/mine', authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('bankDetails');
  if (!mechanic) return res.status(404).json({ message: 'Mechanic profile not found' });
  const [balance, payouts] = await Promise.all([
    balanceFor(mechanic._id),
    Payout.find({ mechanic: mechanic._id }).select('amount status reference note createdAt decidedAt').sort({ createdAt: -1 }).limit(50).lean()
  ]);
  res.json({ balance, payouts });
}));

// @route   POST /api/payouts
// @desc    Ask for everything that is available
router.post('/', authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('bankDetails');
  if (!mechanic) return res.status(404).json({ message: 'Mechanic profile not found' });
  const bank = mechanic.bankDetails;
  if (!bank?.accountNumber || !bank?.bankName) return res.status(400).json({ message: 'Add your bank account first.' });
  const { available, requested } = await balanceFor(mechanic._id);
  if (requested > 0) return res.status(400).json({ message: 'Your last request is still being paid out.' });
  if (available < 1) return res.status(400).json({ message: 'There’s nothing to pay out yet.' });
  try {
    const payout = await Payout.create({
      mechanic: mechanic._id,
      amount: available,
      bank: { bankName: bank.bankName, accountTitle: bank.accountTitle, accountNumber: bank.accountNumber, branchCode: bank.branchCode }
    });
    return res.status(201).json({ payout: { _id: payout._id, amount: payout.amount, status: payout.status, createdAt: payout.createdAt } });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'Your last request is still being paid out.' });
    throw err;
  }
}));

// @route   GET /api/payouts?status=requested
router.get('/', authorize('admin'), [query('status').optional().isIn(['requested', 'paid', 'rejected'])], validate, asyncHandler(async (req, res) => {
  const status = req.query.status || 'requested';
  const [payouts, waiting] = await Promise.all([
    Payout.find({ status })
      .populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name phone email' } })
      .sort({ createdAt: status === 'requested' ? 1 : -1 }).limit(100).lean(),
    Payout.countDocuments({ status: 'requested' })
  ]);
  res.json({ payouts, waiting });
}));

// @route   PUT /api/payouts/:id/paid  { reference }
// @desc    The transfer has been sent. This records it; it does not move money.
router.put('/:id/paid', authorize('admin'), [
  param('id').isMongoId(),
  body('reference').isString().trim().isLength({ min: 3, max: 80 }).withMessage('Enter the reference from your bank or wallet')
], validate, asyncHandler(async (req, res) => {
  const payout = await Payout.findOne({ _id: req.params.id, status: 'requested' });
  if (!payout) return res.status(404).json({ message: 'That request was already dealt with.' });
  // A refund since the request can leave less to pay.
  const { available } = await balanceFor(payout.mechanic, { ignorePayout: payout._id });
  if (available < payout.amount) return res.status(400).json({ message: `Only ${pkr(available)} is owed now, because a customer was refunded. Turn this request down so the mechanic can ask again.` });
  const done = await Payout.findOneAndUpdate(
    { _id: payout._id, status: 'requested' },
    { $set: { status: 'paid', reference: req.body.reference, decidedAt: new Date(), decidedBy: req.user._id } },
    { returnDocument: 'after' }
  );
  if (!done) return res.status(404).json({ message: 'That request was already dealt with.' });
  await tellMechanic(done, { title: say('{price} is on its way', { price: pkr(done.amount) }), lines: [say('We sent {price} to your {bank} account. Reference: {reference}.', { price: pkr(done.amount), bank: done.bank.bankName, reference: done.reference })] });
  return res.json({ payout: done });
}));

// @route   PUT /api/payouts/:id/reject  { note }
router.put('/:id/reject', authorize('admin'), [
  param('id').isMongoId(),
  body('note').isString().trim().isLength({ min: 5, max: 500 }).withMessage('Tell the mechanic why')
], validate, asyncHandler(async (req, res) => {
  const done = await Payout.findOneAndUpdate(
    { _id: req.params.id, status: 'requested' },
    { $set: { status: 'rejected', note: req.body.note, decidedAt: new Date(), decidedBy: req.user._id } },
    { returnDocument: 'after' }
  );
  if (!done) return res.status(404).json({ message: 'That request was already dealt with.' });
  await tellMechanic(done, { title: say('Your payout request needs a change'), lines: [done.note, say('The money is still in your balance, so you can ask again.')] });
  return res.json({ payout: done });
}));

module.exports = router;
