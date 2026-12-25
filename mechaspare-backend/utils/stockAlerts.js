// utils/stockAlerts.js
// Tells people who asked when a part is back in stock, once.
const StockAlert = require('../models/StockAlert');
const SparePart = require('../models/SparePart');
const User = require('../models/User');
const mailer = require('../services/mailer');
const { say, languageOf } = require('./messages');

const tell = async (alert, part, user) => {
  // Whoever removes the request sends the message, so two servers never both do.
  if (!(await StockAlert.deleteOne({ _id: alert._id })).deletedCount || !user) return false;
  const price = `PKR ${part.price.toLocaleString('en-US')}`;
  const path = `/spare-parts/${part._id}`;
  require('../services/pushService').toUser(user._id, {
    title: say('Back in stock: {part}', { part: part.name }), body: say(part.stock <= 5 ? '{price}. Only {n} left.' : '{price}. Order it before it goes.', { price, n: part.stock }), url: path, tag: `stock-${part._id}`
  });
  if (user.email) {
    await mailer.sendQuietly({
      to: user.email,
      ...mailer.letter(languageOf(user), {
        heading: say('{part} is back in stock', { part: part.name }),
        greeting: user.name,
        lines: [say('You asked us to tell you when you could buy it again.'), say(part.stock === 1 ? 'It costs {price}, and there is 1 in stock.' : 'It costs {price}, and there are {n} in stock.', { price, n: part.stock })],
        button: { label: say('See the part'), path },
        footnote: say('This is the only email you’ll get about this part, unless you ask again.')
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
    const users = new Map((await User.find({ _id: { $in: alerts.map((a) => a.user) } }).select('name email preferences.language').lean()).map((u) => [String(u._id), u]));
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
