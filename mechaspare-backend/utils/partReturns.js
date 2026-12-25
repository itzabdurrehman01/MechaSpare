// utils/partReturns.js
// Who can send parts back, how much money that is, and the messages about it.
const PartReturn = require('../models/PartReturn');
const ServiceRequest = require('../models/ServiceRequest');
const User = require('../models/User');
const { say, languageOf } = require('./messages');

const DAY = 24 * 3600_000;
const refOf = (id) => `#${String(id).slice(-6).toUpperCase()}`;
const pkr = (n) => `PKR ${Number(n).toLocaleString('en-US')}`;

/** Last moment a return can be asked for, or null if it isn't possible at all. */
const returnUntil = (order, returnDays) => {
  if (!(returnDays > 0) || order.orderStatus !== 'delivered' || order.paymentStatus !== 'paid') return null;
  // Orders delivered before the date was recorded: their last change is the delivery, or later.
  return new Date(new Date(order.deliveredAt || order.updatedAt).getTime() + returnDays * DAY);
};

/** How many of each part can still be sent back: { partId: quantity }. */
const leftToReturn = (order, returns) => {
  const left = {};
  order.items.forEach((i) => { left[String(i.part)] = (left[String(i.part)] || 0) + i.quantity; });
  returns.filter((r) => ['requested', 'approved', 'refunded'].includes(r.status))
    .forEach((r) => r.items.forEach((i) => { left[String(i.part)] -= i.quantity; }));
  return left;
};

/** What the parts cost the customer, after the promo code. Delivery is added when the whole order goes back because of our mistake. */
const refundFor = (order, items, reason, wholeOrder) => {
  const goods = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const promo = order.subtotal > 0 ? ((order.promoDiscount || 0) * goods) / order.subtotal : 0;
  const delivery = wholeOrder && reason !== 'doesnt_fit' ? order.shippingFee || 0 : 0;
  return Math.max(0, Math.round(goods - promo + delivery));
};

/** Have these parts already been fitted by one of our mechanics? */
const alreadyFitted = async (order) => Boolean(await ServiceRequest.exists({ fitOrder: order._id, status: { $in: ['in_progress', 'completed'] } }));

/** Adds what each order's owner can do about returns: `returnUntil`, `returnable`, `returns`. */
const withReturns = async (orders, returnDays) => {
  const returns = await PartReturn.find({ order: { $in: orders.map((o) => o._id) } }).select('-decidedBy -refund.note').sort({ createdAt: -1 }).lean();
  return orders.map((order) => {
    const o = order.toObject ? order.toObject() : order;
    const own = returns.filter((r) => String(r.order) === String(o._id));
    const until = returnUntil(o, returnDays);
    const left = leftToReturn(o, own);
    const canAsk = until && until > new Date() && !own.some((r) => r.open) && Object.values(left).some((n) => n > 0);
    return { ...o, returns: own, returnUntil: until, returnable: canAsk ? left : null };
  });
};

const TOLD = {
  approved: (r) => ({ title: say('Return accepted for order {ref}', { ref: refOf(r.order) }), lines: [say('You can send the parts back.'), r.instructions] }),
  refused: (r) => ({ title: say('Return not accepted for order {ref}', { ref: refOf(r.order) }), lines: [r.note, say('If you think this is wrong, reply to us from the Help page.')] }),
  refunded: (r) => ({ title: say('Refund for order {ref}', { ref: refOf(r.order) }), lines: [say(r.refund.method === 'credit' ? 'We received your parts and refunded {price} as MechaSpare credit.' : 'We received your parts and refunded {price} to the way you paid.', { price: pkr(r.refund.amount) }), r.note] })
};

const tellCustomer = async (doc) => {
  const mailer = require('../services/mailer');
  const { title, lines } = TOLD[doc.status](doc);
  const path = '/history?tab=orders';
  require('../services/pushService').toUser(doc.user, { title, body: lines, url: path, tag: `return-${doc._id}` });
  const customer = await User.findById(doc.user).select('name email preferences.language').lean();
  if (customer?.email) {
    await mailer.sendQuietly({ to: customer.email, ...mailer.letter(languageOf(customer), { heading: title, greeting: customer.name, lines, button: { label: say('See your order'), path } }) });
  }
};

module.exports = { returnUntil, leftToReturn, refundFor, alreadyFitted, withReturns, tellCustomer, refOf, pkr };
