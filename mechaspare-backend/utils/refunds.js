// utils/refunds.js
// Refund a job or an order: back to the original online payment (cards are
// refunded through Stripe; JazzCash/Easypaisa refunds are recorded and done in
// the merchant portal), or as MechaSpare credit (instant, works for cash too).

const Payment = require('../models/Payment');
const ServiceRequest = require('../models/ServiceRequest');
const Order = require('../models/Order');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');

const refund = async ({ kind, ref, amount, method, reason, adminId }) => {
  const doc = kind === 'service' ? await ServiceRequest.findById(ref) : await Order.findById(ref);
  if (!doc) return { error: `${kind === 'service' ? 'Job' : 'Order'} not found` };
  const paidAmount = kind === 'service' ? (doc.payment?.status === 'paid' ? doc.payment.amount : 0) : (doc.paymentStatus === 'paid' ? doc.total : 0);
  if (!(paidAmount > 0)) return { error: 'There’s no payment to refund' };
  const value = Math.round(Number(amount ?? paidAmount));
  if (!(value > 0) || value > paidAmount) return { error: `Refund must be between PKR 1 and ${paidAmount}` };

  const customerId = kind === 'service' ? doc.customer : doc.user;
  let note = '';
  if (method === 'credit') {
    await User.updateOne({ _id: customerId }, { $inc: { credit: value } });
    note = 'Added as MechaSpare credit';
  } else {
    const payment = await Payment.findOne({ kind, ref, status: 'paid' }).sort({ createdAt: -1 });
    if (!payment) return { error: 'This was paid in cash or by transfer. Refund it as MechaSpare credit instead.' };
    let providerRef;
    if (payment.provider === 'card') {
      try { providerRef = await require('../services/payments/card').refund(payment, value); } catch (err) { return { error: `Stripe refused the refund: ${err.message}` }; }
      note = 'Refunded to the card';
    } else if (payment.provider === 'sandbox') {
      note = 'Test payment refunded';
    } else {
      note = `Send PKR ${value} back from the ${payment.provider === 'jazzcash' ? 'JazzCash' : 'Easypaisa'} merchant portal (reference ${payment.reference})`;
    }
    payment.status = value === payment.amount - (payment.tip || 0) ? 'refunded' : payment.status;
    payment.refund = { amount: value, reason, at: new Date(), by: adminId, providerRef };
    payment.log.push({ event: 'refund', data: { amount: value, reason } });
    await payment.save();
  }

  if (kind === 'service') {
    doc.payment.status = value === paidAmount ? 'refunded' : 'paid';
    doc.payment.refundedAt = new Date();
    doc.payment.refundReason = reason;
    doc.payment.refundAmount = value;
    await doc.save();
    // The mechanic's paid earnings go down by what was given back.
    if (doc.mechanic) await Mechanic.updateOne({ _id: doc.mechanic }, { $inc: { 'earnings.paid': -value, 'earnings.total': -value } });
  } else if (value === paidAmount) {
    doc.paymentStatus = 'refunded';
    await doc.save();
  }
  return { amount: value, method, note };
};

module.exports = { refund };
