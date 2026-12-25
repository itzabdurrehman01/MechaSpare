// utils/refunds.js
// Refund a job or an order: back to the original online payment (cards are
// refunded through Stripe; JazzCash/Easypaisa refunds are recorded and done in
// the merchant portal), or as MechaSpare credit (instant, works for cash too).

const Payment = require('../models/Payment');
const ServiceRequest = require('../models/ServiceRequest');
const Order = require('../models/Order');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');

// An order can be refunded bit by bit. The amount is set aside before any money moves,
// so two refunds at once can't give back more than was paid.
const holdOrderRefund = (order, value, limit) => Order.updateOne(
  { _id: order._id, paymentStatus: 'paid', $expr: { $lte: [{ $add: [{ $ifNull: ['$refundedAmount', 0] }, value] }, limit] } },
  { $inc: { refundedAmount: value } }
);

const refundOrder = async ({ ref, amount, method, reason, adminId }) => {
  const order = await Order.findById(ref);
  if (!order) return { error: 'Order not found' };
  // Credit spent on the order can only come back as credit (a cancelled order already gave it back).
  const spent = order.total + (method === 'credit' && order.orderStatus !== 'cancelled' ? order.creditUsed || 0 : 0);
  const left = order.paymentStatus === 'paid' ? spent - (order.refundedAmount || 0) : 0;
  if (!(left > 0)) return { error: 'There’s no payment to refund' };
  const value = Math.round(Number(amount ?? left));
  if (!(value > 0) || value > left) return { error: `Refund must be between PKR 1 and ${left}` };

  if (!(await holdOrderRefund(order, value, spent)).modifiedCount) return { error: 'This order was just refunded. Refresh and check the amount.' };
  let paid;
  try {
    paid = await payBack({ kind: 'order', ref, customerId: order.user, value, method, reason, adminId });
  } catch (err) { paid = { error: err.message }; }
  if (paid.error) {
    await Order.updateOne({ _id: order._id }, { $inc: { refundedAmount: -value } });
    return paid;
  }
  // Everything went back, so the order counts as refunded.
  const all = order.total + (order.orderStatus !== 'cancelled' ? order.creditUsed || 0 : 0);
  await Order.updateOne({ _id: order._id, refundedAmount: { $gte: all } }, { $set: { paymentStatus: 'refunded' } });
  return { amount: value, method, note: paid.note };
};

/** Move the money: { note } or { error }. */
const payBack = async ({ kind, ref, customerId, value, method, reason, adminId }) => {
  if (method === 'credit') {
    await User.updateOne({ _id: customerId }, { $inc: { credit: value } });
    return { note: 'Added as MechaSpare credit' };
  }
  const payment = await Payment.findOne({ kind, ref, status: 'paid' }).sort({ createdAt: -1 });
  if (!payment) return { error: 'This was paid in cash or by transfer. Refund it as MechaSpare credit instead.' };
  const before = payment.refund?.amount || 0;
  if (before + value > payment.amount) return { error: `Only PKR ${payment.amount - before} of the online payment is left to refund` };
  let providerRef;
  let note;
  if (payment.provider === 'card') {
    try { providerRef = await require('../services/payments/card').refund(payment, value); } catch (err) { return { error: `Stripe refused the refund: ${err.message}` }; }
    note = 'Refunded to the card';
  } else if (payment.provider === 'sandbox') {
    note = 'Test payment refunded';
  } else {
    note = `Send PKR ${value} back from the ${payment.provider === 'jazzcash' ? 'JazzCash' : 'Easypaisa'} merchant portal (reference ${payment.reference})`;
  }
  payment.refund = { amount: before + value, reason, at: new Date(), by: adminId, providerRef };
  if (payment.refund.amount >= payment.amount - (payment.tip || 0)) payment.status = 'refunded';
  payment.log.push({ event: 'refund', data: { amount: value, reason } });
  await payment.save();
  return { note };
};

const refund = async ({ kind, ref, amount, method, reason, adminId }) => {
  if (kind === 'order') return refundOrder({ ref, amount, method, reason, adminId });
  const doc = await ServiceRequest.findById(ref);
  if (!doc) return { error: 'Job not found' };
  const paidAmount = doc.payment?.status === 'paid' ? doc.payment.amount : 0;
  if (!(paidAmount > 0)) return { error: 'There’s no payment to refund' };
  const value = Math.round(Number(amount ?? paidAmount));
  if (!(value > 0) || value > paidAmount) return { error: `Refund must be between PKR 1 and ${paidAmount}` };

  const { error, note } = await payBack({ kind, ref, customerId: doc.customer, value, method, reason, adminId });
  if (error) return { error };
  doc.payment.status = value === paidAmount ? 'refunded' : 'paid';
  doc.payment.refundedAt = new Date();
  doc.payment.refundReason = reason;
  doc.payment.refundAmount = value;
  await doc.save();
  // The mechanic's paid earnings go down by what was given back.
  if (doc.mechanic) await Mechanic.updateOne({ _id: doc.mechanic }, { $inc: { 'earnings.paid': -value, 'earnings.total': -value } });
  return { amount: value, method, note };
};

module.exports = { refund };
