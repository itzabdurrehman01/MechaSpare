// utils/mechanicStats.js
// How often mechanics answer requests and finish the jobs they take.
const ServiceRequest = require('../models/ServiceRequest');

const SINCE = 90 * 86400_000;

/** { [mechanicId]: { completion (0-1), lastJobAt } }. Someone without jobs starts at 1. */
const statsOf = async (ids) => {
  const rows = await ServiceRequest.aggregate([
    { $match: { mechanic: { $in: ids }, status: { $in: ['completed', 'cancelled'] }, createdAt: { $gt: new Date(Date.now() - SINCE) } } },
    { $group: {
      _id: '$mechanic',
      finished: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      dropped: { $sum: { $cond: [{ $and: [{ $eq: ['$cancellation.by', 'mechanic'] }, { $eq: ['$cancellation.late', true] }] }, 1, 0] } },
      lastJobAt: { $max: '$completionTime' }
    } }
  ]);
  const found = new Map(rows.map((r) => [String(r._id), r]));
  return Object.fromEntries(ids.map((id) => {
    const r = found.get(String(id));
    const total = (r?.finished || 0) + (r?.dropped || 0);
    return [String(id), { finished: r?.finished || 0, dropped: r?.dropped || 0, completion: total ? r.finished / total : 1, lastJobAt: r?.lastJobAt || null }];
  }));
};

/** For the mechanic's own page: percentages over the last 90 days, null until there's something to count. */
const myStats = async (mechanicId) => {
  const recent = { createdAt: { $gt: new Date(Date.now() - SINCE) } };
  const [s, seen, answered] = await Promise.all([
    statsOf([mechanicId]),
    ServiceRequest.countDocuments({ ...recent, seenBy: mechanicId }),
    ServiceRequest.countDocuments({ ...recent, seenBy: mechanicId, 'bids.mechanic': mechanicId })
  ]);
  const { finished, dropped } = s[String(mechanicId)];
  return { acceptance: seen ? Math.round((answered / seen) * 100) : null, completion: finished + dropped ? Math.round((finished / (finished + dropped)) * 100) : null, seen, answered, finished, dropped };
};

module.exports = { statsOf, myStats };
