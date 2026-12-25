// utils/payouts.js
// What MechaSpare owes a mechanic. Cash and direct transfers go straight from the
// customer to the mechanic, so only money taken through an online payment counts:
//   online payments - refunds - MechaSpare's fee - payouts already sent or asked for
const Payment = require('../models/Payment');
const Payout = require('../models/Payout');
const ServiceRequest = require('../models/ServiceRequest');
const Settings = require('../models/Settings');

const balanceFor = async (mechanicId, { ignorePayout } = {}) => {
  const jobs = await ServiceRequest.find({ mechanic: mechanicId, status: 'completed' }).select('payment').lean();
  const refunded = new Map(jobs.map((j) => [String(j._id), Number(j.payment?.refundAmount) || 0]));
  const [payments, payouts, settings] = await Promise.all([
    Payment.find({ kind: 'service', ref: { $in: jobs.map((j) => j._id) }, status: { $in: ['paid', 'refunded'] } }).select('ref amount tip feePercent').lean(),
    Payout.find({ mechanic: mechanicId, status: { $in: ['requested', 'paid'] } }).select('amount status').lean(),
    Settings.current()
  ]);
  let received = 0;
  let fee = 0;
  payments.forEach((p) => {
    const kept = Math.max(0, p.amount - (refunded.get(String(p.ref)) || 0));
    received += kept;
    // No fee on tips. The fee that applied when the customer paid; older payments use today's.
    fee += Math.round(Math.max(0, kept - (p.tip || 0)) * Number(p.feePercent ?? settings.commissionPercent ?? 0) / 100);
  });
  const sum = (status) => payouts.filter((p) => p.status === status && String(p._id) !== String(ignorePayout)).reduce((t, p) => t + p.amount, 0);
  const paidOut = sum('paid');
  const requested = sum('requested');
  return { received, fee, paidOut, requested, available: Math.max(0, received - fee - paidOut - requested) };
};

module.exports = { balanceFor };
