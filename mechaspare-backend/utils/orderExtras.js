// utils/orderExtras.js
// When an order is cancelled, give back the credit it used and free its promo use.
const User = require('../models/User');
const Promo = require('../models/Promo');

const restoreOrderExtras = async (order) => {
  if (order.creditUsed > 0) await User.updateOne({ _id: order.user }, { $inc: { credit: order.creditUsed } });
  if (order.promoCode) {
    await Promo.updateOne({ code: order.promoCode, 'usedBy.order': order._id }, { $inc: { usedCount: -1 }, $pull: { usedBy: { order: order._id } } });
  }
};

module.exports = { restoreOrderExtras };
