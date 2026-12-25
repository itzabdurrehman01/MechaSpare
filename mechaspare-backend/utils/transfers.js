// utils/transfers.js
// Parts paid by sending money to the shop's own bank or wallet account.
const User = require('../models/User');
const { say, languageOf } = require('./messages');

const TRANSFER_WINDOW_MS = 24 * 3600_000; // how long an order waits for the customer to send it

const refOf = (order) => `#${String(order._id).slice(-6).toUpperCase()}`;
const pkr = (n) => `PKR ${Number(n).toLocaleString('en-PK')}`;

const tellAdmins = async (order) => {
  const push = require('../services/pushService');
  const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id').limit(5).lean();
  admins.forEach((a) => push.toUser(a._id, { title: `Check a transfer of ${pkr(order.total)}`, body: `Order ${refOf(order)}. Open your bank or wallet app and see if it arrived.`, url: '/admin/orders', tag: `transfer-${order._id}` }));
};

const tellCustomer = async (order, received) => {
  const push = require('../services/pushService');
  const mailer = require('../services/mailer');
  const title = say(received ? 'Payment received for order {ref}' : 'We couldn’t find your transfer for order {ref}', { ref: refOf(order) });
  const text = received
    ? say('Your transfer of {price} arrived. We’re getting your parts ready.', { price: pkr(order.total) })
    : say('Check the transaction ID on your receipt and enter it again within 24 hours, or the order will be cancelled.');
  push.toUser(order.user, { title, body: text, url: '/history?tab=orders', tag: `order-${order._id}` });
  const customer = await User.findById(order.user).select('name email preferences.language').lean();
  if (customer?.email) {
    await mailer.sendQuietly({
      to: customer.email,
      ...(received ? {} : { validFor: TRANSFER_WINDOW_MS }),
      ...mailer.letter(languageOf(customer), { heading: title, greeting: customer.name, lines: [text], button: { label: say('See your order'), path: '/history?tab=orders' } })
    });
  }
};

module.exports = { TRANSFER_WINDOW_MS, tellAdmins, tellCustomer };
