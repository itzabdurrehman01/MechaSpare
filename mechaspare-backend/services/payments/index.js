// services/payments/index.js
// Online payments for mechanic jobs and parts orders, across providers.

const crypto = require('crypto');
const Payment = require('../../models/Payment');
const ServiceRequest = require('../../models/ServiceRequest');
const Order = require('../../models/Order');
const Mechanic = require('../../models/Mechanic');

const providers = {
  jazzcash: require('./jazzcash'),
  easypaisa: require('./easypaisa'),
  card: require('./card'),
  sandbox: require('./sandbox'),
};

const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0].trim().replace(/\/$/, '');
const backendUrl = () => (process.env.BACKEND_PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '');

/** Methods this server can take right now, for the payment screen. */
const availableMethods = () => Object.values(providers)
  .filter((p) => p.enabled())
  .map((p) => ({ id: p.id, label: p.label }));

// What is being paid for, and how much. Amounts always come from our records.
const loadTarget = async (kind, ref, userId) => {
  if (kind === 'service') {
    const job = await ServiceRequest.findOne({ _id: ref, customer: userId });
    if (!job) return { error: 'Job not found' };
    if (job.status !== 'completed') return { error: 'You can pay once the job is done' };
    if (job.payment?.status === 'paid') return { error: 'This job is already paid' };
    const amount = job.pricing.finalPrice ?? job.pricing.customerOffer;
    return { doc: job, amount, description: `MechaSpare: ${job.issue || 'mechanic job'}`.slice(0, 100) };
  }
  if (kind === 'order') {
    const order = await Order.findOne({ _id: ref, user: userId });
    if (!order) return { error: 'Order not found' };
    if (order.orderStatus === 'cancelled') return { error: 'This order was cancelled' };
    if (order.paymentStatus === 'paid') return { error: 'This order is already paid' };
    return { doc: order, amount: order.total, description: `MechaSpare parts order #${String(order._id).slice(-6).toUpperCase()}` };
  }
  return { error: 'Unknown payment type' };
};

const newReference = () => `MS${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

/** Start paying. Returns { payment, action } where action is a redirect or a form to post. */
const startPayment = async ({ user, kind, ref, provider, returnOrigin, tip: wanted = 0 }) => {
  const adapter = providers[provider];
  if (!adapter || !adapter.enabled()) return { error: 'That payment method isn’t available' };
  const target = await loadTarget(kind, ref, user._id);
  if (target.error) return { error: target.error };
  if (!(target.amount > 0)) return { error: 'Nothing to pay' };

  const tip = kind === 'service' ? wanted : 0;

  const payment = await Payment.create({
    user: user._id, kind, ref, provider, amount: target.amount + tip, tip, reference: newReference(), returnOrigin,
    log: [{ event: 'started' }]
  });
  const returnUrl = `${backendUrl()}/api/payments/return/${provider}`;
  const cancelUrl = `${backendUrl()}/api/payments/return/${provider}/cancel?ref=${payment.reference}`;
  const action = await adapter.start({
    payment, returnUrl, cancelUrl, frontendUrl: returnOrigin || frontendUrl(), description: target.description,
    customer: { email: user.email, phone: user.phone }
  });
  if (action.providerRef) payment.providerRef = action.providerRef;
  payment.status = 'pending';
  await payment.save();
  return { payment, action };
};

// The job or order the payment was for is now paid.
const markTargetPaid = async (payment) => {
  require('../../utils/referrals').maybeRewardReferral(payment.user);
  if (payment.kind === 'service') {
    const job = await ServiceRequest.findById(payment.ref).populate('mechanic');
    if (!job || job.payment?.status === 'paid') return;
    const tip = payment.tip || 0;
    job.payment = { method: 'online', status: 'paid', transactionId: `${payment.provider}:${payment.providerRef || payment.reference}`, amount: payment.amount - tip, tip, paidAt: new Date() };
    await job.save();
    const wallet = require('../../utils/wallet');
    await wallet.jobPaid(job, { direct: false });
    const mechanic = job.mechanic;
    if (mechanic && mechanic.earnings) {
      const earned = payment.amount - tip - wallet.feesIn(job);
      mechanic.earnings.pending = Math.max(0, (mechanic.earnings.pending || 0) - earned);
      mechanic.earnings.paid = (mechanic.earnings.paid || 0) + earned + tip;
      mechanic.earnings.total = (mechanic.earnings.total || 0) + tip;
      await Mechanic.updateOne({ _id: mechanic._id }, { $set: { earnings: mechanic.earnings } });
    }
  } else {
    await Order.updateOne({ _id: payment.ref, paymentStatus: { $ne: 'paid' } }, { $set: { paymentStatus: 'paid', paymentMethod: payment.provider } });
  }
};

/** Record a provider's answer. Safe to call twice. Returns the payment. */
const settle = async ({ reference, paid, providerRef, amount, reason, event = 'return', data }) => {
  const payment = await Payment.findOne({ reference });
  if (!payment) return null;
  if (payment.status === 'paid' || payment.status === 'refunded') return payment; // already settled
  payment.log.push({ event, data });
  if (paid) {
    if (amount != null && Math.abs(Number(amount) - payment.amount) > 0.5) {
      payment.status = 'failed';
      payment.failureReason = `Amount mismatch: paid ${amount}, expected ${payment.amount}`;
    } else {
      payment.status = 'paid';
      payment.paidAt = new Date();
      if (payment.kind === 'service') payment.feePercent = (await require('../../models/Settings').current()).commissionPercent || 0;
      if (providerRef) payment.providerRef = providerRef;
    }
  } else {
    payment.status = 'failed';
    payment.failureReason = reason || 'Payment was not completed';
  }
  await payment.save();
  if (payment.status === 'paid') await markTargetPaid(payment);
  return payment;
};

/** Where to send the customer after paying. */
const resultUrl = (payment) => `${payment?.returnOrigin || frontendUrl()}/payment/result/${payment ? payment._id : 'unknown'}`;

module.exports = { providers, availableMethods, startPayment, settle, resultUrl, frontendUrl, backendUrl, markTargetPaid };
