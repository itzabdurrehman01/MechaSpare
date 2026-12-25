// routes/wallet.js
// A mechanic's wallet: the balance, every movement, and topping it up with a bank or wallet transfer.
const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const TopUp = require('../models/TopUp');
const WalletEntry = require('../models/WalletEntry');
const Payment = require('../models/Payment');
const Payout = require('../models/Payout');
const ServiceRequest = require('../models/ServiceRequest');
const Settings = require('../models/Settings');
const wallet = require('../utils/wallet');
const { balanceFor } = require('../utils/payouts');
const { notifyAdmins } = require('../utils/notifyAdmins');
const push = require('../services/pushService');
const { say } = require('../utils/messages');

const router = express.Router();
router.use(verifyToken);
const pkr = (n) => `PKR ${Number(n).toLocaleString('en-US')}`;

/** Every movement in one list, newest first. */
const history = async (mechanicId) => {
  const jobs = await ServiceRequest.find({ mechanic: mechanicId, status: 'completed', 'payment.method': 'online' }).select('issue payment extras').sort({ updatedAt: -1 }).limit(100).lean();
  const byId = new Map(jobs.map((j) => [String(j._id), j]));
  const [rows, payments, payouts, { commissionPercent }] = await Promise.all([
    WalletEntry.find({ mechanic: mechanicId }).sort({ createdAt: -1 }).limit(100).populate('job', 'issue').lean(),
    Payment.find({ kind: 'service', ref: { $in: jobs.map((j) => j._id) }, status: { $in: ['paid', 'refunded'] } }).select('ref amount tip feePercent paidAt createdAt').lean(),
    Payout.find({ mechanic: mechanicId, status: { $in: ['requested', 'paid'] } }).select('amount status createdAt').sort({ createdAt: -1 }).limit(50).lean(),
    Settings.current()
  ]);
  return [
    ...rows.map((r) => ({ _id: r._id, type: r.type, amount: r.amount, at: r.createdAt, about: r.job?.issue || '', note: r.type === 'adjustment' ? r.note : undefined })),
    ...payments.map((p) => {
      const job = byId.get(String(p.ref));
      const kept = Math.max(0, p.amount - (Number(job.payment?.refundAmount) || 0));
      const fee = Math.round(wallet.labourOf(job, kept - (p.tip || 0)) * Number(p.feePercent ?? commissionPercent ?? 0) / 100);
      return { _id: p._id, type: 'online', amount: kept - fee, fee, at: p.paidAt || p.createdAt, about: job.issue };
    }),
    ...payouts.map((p) => ({ _id: p._id, type: p.status === 'paid' ? 'payout' : 'payout_waiting', amount: -p.amount, at: p.createdAt, about: '' }))
  ].sort((a, b) => b.at - a.at).slice(0, 100);
};

// @route   GET /api/wallet/mine
router.get('/mine', authorize('mechanic'), asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('_id');
  if (!mechanic) return res.status(404).json({ message: 'Mechanic profile not found' });
  const [balance, entries, topups, s] = await Promise.all([
    balanceFor(mechanic._id), history(mechanic._id), TopUp.find({ mechanic: mechanic._id }).select('amount reference status note createdAt').sort({ createdAt: -1 }).limit(10).lean(), Settings.current()
  ]);
  res.json({ balance: balance.balance, minimum: s.walletMinimum, blocked: balance.balance < s.walletMinimum, commissionPercent: s.commissionPercent, entries, topups, accounts: s.transferAccounts || [] });
}));

// @route   POST /api/wallet/topups  { amount, account, reference }
router.post('/topups', authorize('mechanic'), [
  body('amount').isInt({ min: 100, max: 200000 }).withMessage('Enter an amount between PKR 100 and 200,000').toInt(),
  body('account').optional().isString().trim().isLength({ max: 60 }),
  body('reference').isString().trim().isLength({ min: 4, max: 60 }).withMessage('Enter the transaction number from your transfer')
], validate, asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findOne({ user: req.user._id }).select('_id');
  if (!mechanic) return res.status(404).json({ message: 'Mechanic profile not found' });
  const { amount, account, reference } = req.body;
  if (!(await Settings.current()).transferAccounts?.length) return res.status(400).json({ message: 'Top-ups aren’t open yet. Contact us from the Help page.' });
  if (await TopUp.exists({ reference, status: 'received' })) return res.status(400).json({ message: 'This transaction number was already used' });
  try {
    const topup = await TopUp.create({ mechanic: mechanic._id, amount, account, reference });
    notifyAdmins({ title: `Wallet top-up: ${pkr(amount)}`, body: `${req.user.name} says they sent it. Check that it arrived.`, url: '/admin/payouts', tag: `topup-${topup._id}`, button: 'Check it' }).catch(() => {});
    return res.status(201).json({ topup });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'We’re still checking your last top-up.' });
    throw err;
  }
}));

// ---- Admin ----
const people = { path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name phone' } };

// @route   GET /api/wallet/topups?status=requested
router.get('/topups', authorize('admin'), [query('status').optional().isIn(['requested', 'received', 'rejected'])], validate, asyncHandler(async (req, res) => {
  const status = req.query.status || 'requested';
  const [topups, waiting] = await Promise.all([TopUp.find({ status }).sort({ createdAt: status === 'requested' ? 1 : -1 }).limit(100).populate(people).lean(), TopUp.countDocuments({ status: 'requested' })]);
  res.json({ topups, waiting });
}));

// @route   PUT /api/wallet/topups/:id  { received, note }
router.put('/topups/:id', authorize('admin'), [
  param('id').isMongoId(), body('received').isBoolean({ strict: true }), body('note').optional().isString().trim().isLength({ max: 300 })
], validate, asyncHandler(async (req, res) => {
  const { received, note } = req.body;
  if (!received && !(note?.length >= 5)) return res.status(400).json({ message: 'Tell the mechanic why' });
  const topup = await TopUp.findOneAndUpdate({ _id: req.params.id, status: 'requested' }, { $set: { status: received ? 'received' : 'rejected', note, decidedAt: new Date(), decidedBy: req.user._id } }, { returnDocument: 'after' });
  if (!topup) return res.status(404).json({ message: 'That request was already dealt with.' });
  if (received) await wallet.add({ mechanic: topup.mechanic, type: 'topup', amount: topup.amount, key: `topup:${topup._id}`, note: topup.reference, by: req.user._id });
  push.toMechanic(topup.mechanic, received
    ? { title: say('{price} added to your wallet', { price: pkr(topup.amount) }), body: say('Your top-up arrived.'), url: '/mechanic/payouts', tag: `topup-${topup._id}` }
    : { title: say('We couldn’t find your top-up'), body: note, url: '/mechanic/payouts', tag: `topup-${topup._id}` });
  return res.json({ topup });
}));

// @route   POST /api/wallet/adjust  { mechanic, amount, note, key }   put a mistake right with a new row
router.post('/adjust', authorize('admin'), [
  body('mechanic').isMongoId(), body('amount').isInt({ min: -200000, max: 200000 }).custom((v) => Number(v) !== 0).withMessage('Enter an amount, with a minus to take money off').toInt(),
  body('note').isString().trim().isLength({ min: 5, max: 300 }).withMessage('Say what it’s for. The mechanic sees this.'), body('key').isString().matches(/^[\w-]{8,64}$/)
], validate, asyncHandler(async (req, res) => {
  const mechanic = await Mechanic.findById(req.body.mechanic).select('_id');
  if (!mechanic) return res.status(404).json({ message: 'Mechanic not found' });
  await wallet.add({ mechanic: mechanic._id, type: 'adjustment', amount: req.body.amount, note: req.body.note, key: `adjust:${req.body.key}`, by: req.user._id });
  return res.status(201).json({ balance: (await balanceFor(mechanic._id)).balance });
}));

module.exports = router;
