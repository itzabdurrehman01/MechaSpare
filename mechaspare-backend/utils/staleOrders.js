// utils/staleOrders.js
// Online orders reserve stock when placed. If the payment never completes,
// cancel the order after a while and put the stock back.

const Order = require('../models/Order');
const SparePart = require('../models/SparePart');

const STALE_AFTER_MS = (Number(process.env.UNPAID_ORDER_MINUTES) || 60) * 60 * 1000;

const cancelStaleOnlineOrders = async () => {
  const unpaid = {
    paymentStatus: { $ne: 'paid' },
    orderStatus: 'pending',
    $or: [
      { paymentMethod: { $nin: ['cod', 'transfer', null] }, createdAt: { $lt: new Date(Date.now() - STALE_AFTER_MS) } },
      // A transfer the customer says they sent waits for an admin, however long that takes.
      { paymentMethod: 'transfer', 'transfer.sentAt': null, 'transfer.dueAt': { $lt: new Date() } }
    ]
  };
  const stale = await Order.find(unpaid);
  for (const order of stale) {
    const res = await Order.updateOne({ _id: order._id, ...unpaid },
      { $set: { orderStatus: 'cancelled', paymentStatus: 'failed', notes: `${order.notes ? `${order.notes}\n` : ''}Cancelled: ${order.paymentMethod === 'transfer' ? 'no transfer was sent in time' : 'online payment not completed'}.` } });
    if (res.modifiedCount) {
      await Promise.all(order.items.map((i) => SparePart.updateOne({ _id: i.part }, { $inc: { stock: i.quantity } })));
      require('./stockAlerts').stockAdded(order.items.map((i) => i.part));
      require('../middleware/cacheResponse').clearPartsCache();
      await require('./orderExtras').restoreOrderExtras(order);
    }
  }
  return stale.length;
};

const scheduleStaleOrderCleanup = (logger = console) => {
  if (process.env.NODE_ENV === 'test') return null;
  const run = () => cancelStaleOnlineOrders()
    .then((n) => { if (n) logger.info(`Cancelled ${n} unpaid online order(s) and returned their stock`); })
    .catch((err) => logger.error(`Unpaid order cleanup failed: ${err.message}`));
  return setInterval(run, 10 * 60 * 1000);
};

module.exports = { cancelStaleOnlineOrders, scheduleStaleOrderCleanup };
