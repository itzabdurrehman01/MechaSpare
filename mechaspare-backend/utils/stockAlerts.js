// utils/stockAlerts.js
// Tells people who asked when a part is back in stock, once.
const StockAlert = require('../models/StockAlert');
const SparePart = require('../models/SparePart');
const User = require('../models/User');
const mailer = require('../services/mailer');

const tell = async (alert, part, user) => {
  // Whoever removes the request sends the message, so two servers never both do.
  if (!(await StockAlert.deleteOne({ _id: alert._id })).deletedCount || !user) return false;
  const price = `PKR ${part.price.toLocaleString('en-US')}`;
  const path = `/spare-parts/${part._id}`;
  require('../services/pushService').toUser(user._id, {
    title: `Back in stock: ${part.name}`, body: `${price}. ${part.stock <= 5 ? `Only ${part.stock} left.` : 'Order it before it goes.'}`, url: path, tag: `stock-${part._id}`
  });
  if (user.email) {
    await mailer.sendQuietly({
      to: user.email,
      subject: `${part.name} is back in stock`,
      html: mailer.template({
        heading: `${part.name} is back in stock`,
        greeting: user.name,
        lines: ['You asked us to tell you when you could buy it again.', `It costs ${price}, and there ${part.stock === 1 ? 'is 1' : `are ${part.stock}`} in stock.`],
        button: { label: 'See the part', path },
        footnote: 'This is the only email you’ll get about this part, unless you ask again.'
      })
    });
  }
  return true;
};

/** Send every alert whose part can be bought again. Returns how many people were told. */
const sendDue = async (partIds) => {
  const waiting = await StockAlert.distinct('part', partIds ? { part: { $in: partIds } } : {});
  if (!waiting.length) return 0;
  const parts = await SparePart.find({ _id: { $in: waiting }, stock: { $gt: 0 }, isActive: true }).select('name price stock').lean();
  let told = 0;
  for (const part of parts) {
    const alerts = await StockAlert.find({ part: part._id }).sort({ createdAt: 1 }).limit(200).lean();
    const users = new Map((await User.find({ _id: { $in: alerts.map((a) => a.user) } }).select('name email').lean()).map((u) => [String(u._id), u]));
    for (const a of alerts) if (await tell(a, part, users.get(String(a.user)))) told += 1;
  }
  return told;
};

/** After stock was added; never holds up or breaks the request that added it. */
const stockAdded = (partIds) => { sendDue(partIds).catch((err) => console.error(`Back-in-stock alerts failed: ${err.message}`)); };

const scheduleStockAlerts = (logger = console) => {
  if (process.env.NODE_ENV === 'test') return null;
  return setInterval(() => sendDue().catch((err) => logger.error(`Back-in-stock alerts failed: ${err.message}`)), 10 * 60_000);
};

module.exports = { sendDue, stockAdded, scheduleStockAlerts };
