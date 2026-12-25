// utils/payouts.js
// What MechaSpare owes a mechanic. Cash and direct transfers go straight from the
// customer to the mechanic, so only money taken through an online payment counts:
//   online payments - refunds - MechaSpare's fee - payouts already sent or asked for
//   + the wallet: top-ups, our fee on cash jobs, cancellation fees (utils/wallet.js)
// The fee is on the work only, not on parts.
const Payment = require('../models/Payment');
const Payout = require('../models/Payout');
const ServiceRequest = require('../models/ServiceRequest');
const Settings = require('../models/Settings');
const wallet = require('./wallet');

const balanceFor = async (mechanicId, { ignorePayout } = {}) => {
  const jobs = await ServiceRequest.find({ mechanic: mechanicId, status: 'completed' }).select('payment extras').lean();
  const byId = new Map(jobs.map((j) => [String(j._id), j]));
  const refunded = new Map(jobs.map((j) => [String(j._id), Number(j.payment?.refundAmount) || 0]));
  const [payments, payouts, settings, moved] = await Promise.all([
    Payment.find({ kind: 'service', ref: { $in: jobs.map((j) => j._id) }, status: { $in: ['paid', 'refunded'] } }).select('ref amount tip feePercent').lean(),
    Payout.find({ mechanic: mechanicId, status: { $in: ['requested', 'paid'] } }).select('amount status').lean(),
    Settings.current(),
    wallet.sumFor(mechanicId)
  ]);
  let received = 0;
  let fee = 0;
  payments.forEach((p) => {
    const kept = Math.max(0, p.amount - (refunded.get(String(p.ref)) || 0));
    received += kept;
    // No fee on tips. The fee that applied when the customer paid; older payments use today's.
    fee += Math.round(wallet.labourOf(byId.get(String(p.ref)), kept - (p.tip || 0)) * Number(p.feePercent ?? settings.commissionPercent ?? 0) / 100);
  });
  const sum = (status) => payouts.filter((p) => p.status === status && String(p._id) !== String(ignorePayout)).reduce((t, p) => t + p.amount, 0);
  const paidOut = sum('paid');
  const requested = sum('requested');
  const balance = received - fee - paidOut - requested + moved;
  return { received, fee, paidOut, requested, wallet: moved, balance, available: Math.max(0, balance) };
};

module.exports = { balanceFor };
