// utils/jobRules.js
//
// Rules for when a job doesn't go to plan: the start code, late cancellations
// (and the pause that follows several), and the repair guarantee.
const crypto = require('crypto');
const { say } = require('./messages');
const ServiceRequest = require('../models/ServiceRequest');
const Settings = require('../models/Settings');
const User = require('../models/User');

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const pkTime = (d) => new Date(d).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi' });

// ---- Start code: proves the right mechanic is at the car ----
const CODE_TRIES = 5;
const CODE_WAIT = 10 * MINUTE;

/** The job's 4-digit code, made the first time it's needed. Only ever shown to the customer. */
const startCodeOf = async (jobId) => {
  await ServiceRequest.updateOne({ _id: jobId, startCode: null }, { $set: { startCode: String(crypto.randomInt(1000, 10000)) } });
  return (await ServiceRequest.findById(jobId).select('+startCode').lean())?.startCode;
};

/** null when the code is right, else what to tell the mechanic. */
const checkStartCode = async (jobId, given) => {
  if (!/^\d{4}$/.test(String(given ?? ''))) {
    return 'Type the customer’s 4-digit start code. It’s on their screen. If you can’t see where to type it, update your MechaSpare app.';
  }
  const code = await startCodeOf(jobId);
  // Counted before comparing, so many tries at once can't get past the limit.
  const now = new Date();
  const tried = await ServiceRequest.findOneAndUpdate(
    { _id: jobId, $or: [{ startCodeLockedUntil: null }, { startCodeLockedUntil: { $lte: now } }] },
    { $inc: { startCodeFails: 1 } }, { returnDocument: 'after' }
  ).select('+startCodeFails').lean();
  if (!tried || tried.startCodeFails > CODE_TRIES) return 'Too many wrong codes. Wait 10 minutes, then try again.';
  if (String(given) === code) return null;
  if (tried.startCodeFails === CODE_TRIES) {
    await ServiceRequest.updateOne({ _id: jobId }, { $set: { startCodeLockedUntil: new Date(+now + CODE_WAIT), startCodeFails: 0 } });
    return 'Too many wrong codes. Wait 10 minutes, then try again.';
  }
  return 'That code isn’t right. Check it on the customer’s screen.';
};

// ---- Cancelling ----
const SLOW_MECHANIC = 60 * MINUTE; // set off this long ago and still not there
const NO_SHOW = 15 * MINUTE;       // how long a mechanic waits at the car
const COUNT_FOR = 30 * DAY;
const CHANGED_MIND = 2 * MINUTE;   // a customer can still cancel freely this soon after booking

/** Would cancelling now let the other side down? `by` is customer, mechanic or admin. */
const isLateCancel = (job, by, now = Date.now()) => {
  // They were asked to agree again after something changed.
  if (job.change?.at) return false;
  if (by === 'customer') {
    if (job.acceptedAt && now - job.acceptedAt < CHANGED_MIND) return false;
    if (job.status === 'on_the_way') return !(job.leftAt && now - job.leftAt > SLOW_MECHANIC);
    return job.status === 'arrived';
  }
  if (by === 'mechanic') {
    if (job.status === 'arrived') return !(job.actualArrival && now - job.actualArrival > NO_SHOW);
    if (job.status === 'accepted') return !(job.isScheduled && job.scheduleDate - now > 3 * HOUR);
    return job.status === 'on_the_way';
  }
  return false;
};

/** What the customer owes the mechanic when they cancel now: { amount, kind } or null. */
const cancelFee = async (job, by, now = Date.now()) => {
  if (by !== 'customer' || !job.mechanic || job.guaranteeOf || job.place === 'workshop' || !isLateCancel(job, by, now)) return null;
  const { travelFee, visitFee } = await Settings.current();
  const kind = job.status === 'arrived' ? 'visit' : 'travel';
  const amount = Math.min(kind === 'visit' ? visitFee : travelFee, job.pricing?.finalPrice || 0);
  return amount > 0 ? { amount, kind } : null;
};

const lateCount = async (userId, by, mechanicId, now = Date.now()) => {
  const user = await User.findById(userId).select('bookingPause').lean();
  const since = new Date(Math.max(now - COUNT_FOR, +(user?.bookingPause?.forgivenAt || 0)));
  return ServiceRequest.countDocuments({
    ...(by === 'mechanic' ? { mechanic: mechanicId } : { customer: userId }),
    'cancellation.by': by, 'cancellation.late': true, 'cancellation.at': { $gt: since }
  });
};

/** Stop an account taking part in jobs until then. Never shortens a pause it already has. */
const pause = (userId, until, reason) => User.updateOne(
  { _id: userId, $or: [{ 'bookingPause.until': null }, { 'bookingPause.until': { $lt: until } }] },
  { $set: { 'bookingPause.until': until, 'bookingPause.reason': reason } }
);

/** What cancelling would mean for this person, for the question before they do it. */
const cancelPreview = async (job, by, userId, mechanicId) => {
  const { cancelLimit } = await Settings.current();
  const late = cancelLimit > 0 && isLateCancel(job, by);
  return { late, count: late ? await lateCount(userId, by, mechanicId) : 0, limit: cancelLimit, fee: (await cancelFee(job, by))?.amount || 0 };
};

/** After a late cancellation: count it, and pause the account at the limit. Returns a message or ''. */
const afterLateCancel = async (userId, by, mechanicId) => {
  const { cancelLimit: limit } = await Settings.current();
  if (!limit) return '';
  const count = await lateCount(userId, by, mechanicId);
  const what = by === 'mechanic' ? 'take jobs' : 'book a mechanic';
  if (count < limit) return `That’s ${count} late ${count === 1 ? 'cancellation' : 'cancellations'} in 30 days. After ${limit}, you can’t ${what} for a day.`;
  const until = new Date(Date.now() + (count === limit ? DAY : 7 * DAY));
  await pause(userId, until, 'late');
  return `You’ve cancelled late ${count} times in 30 days, so you can’t ${what} until ${pkTime(until)}.`;
};

/** { until, reason } while this account can't be used for jobs, else null. */
const pauseOf = async (userId) => {
  const [user, { cancelLimit }] = await Promise.all([User.findById(userId).select('bookingPause').lean(), Settings.current()]);
  const { until, reason = 'late' } = user?.bookingPause || {};
  return until > new Date() && (cancelLimit > 0 || reason !== 'late') ? { until, reason } : null;
};
const pausedUntil = async (userId) => (await pauseOf(userId))?.until || null;

/** For holds that only an admin ends. */
const UNTIL_REVIEWED = () => new Date(Date.now() + 3650 * DAY);

const pauseMessage = (until, by, reason) => (reason === 'review'
  ? 'Your account is on hold while our team looks into a safety report. We’ll contact you. You can also write to us from the Help page.'
  : reason === 'rating'
  ? 'Your account is on hold because of a low rating. Our team will contact you. You can also write to us from the Help page.'
  : reason === 'fake'
  ? `A mechanic reported that nobody was at the car, so you can’t book a mechanic until ${pkTime(until)}. Contact us from the Help page if this is a mistake.`
  : `You cancelled late several times, so you can’t ${by === 'mechanic' ? 'take jobs' : 'book a mechanic'} until ${pkTime(until)}. Contact us from the Help page if this is a mistake.`);

// ---- Fake requests ----
const FAKE_FOR = 90 * DAY;
const FAKE_WAIT = 5 * MINUTE; // at the car before it can be reported
const FAKE_LIMIT = 2;         // different mechanics, before booking stops on its own

/** Mechanics who reported this customer lately and weren't found wrong. */
const fakeReporters = async (userId, now = Date.now()) => {
  const user = await User.findById(userId).select('bookingPause').lean();
  const since = new Date(Math.max(now - FAKE_FOR, +(user?.bookingPause?.forgivenAt || 0)));
  return ServiceRequest.distinct('mechanic', { customer: userId, 'fakeReport.status': { $in: ['open', 'confirmed'] }, 'fakeReport.at': { $gt: since } });
};

/** After a report: booking stops for a week once two different mechanics have made one. */
const afterFakeReport = async (userId) => {
  if ((await fakeReporters(userId)).length < FAKE_LIMIT) return false;
  await pause(userId, new Date(Date.now() + 7 * DAY), 'fake');
  return true;
};

/**
 * What mechanics should know about customers before they drive out:
 * { [id]: { finished, warning } }, where warning is 'fake', 'late' or null.
 */
const customerRecords = async (customers, now = Date.now()) => {
  const ids = [...new Map(customers.filter(Boolean).map((c) => [String(c._id || c), c._id || c])).values()];
  const [users, jobs] = await Promise.all([
    User.find({ _id: { $in: ids } }).select('bookingPause').lean(),
    ServiceRequest.find({ customer: { $in: ids }, $or: [{ status: 'completed' }, { 'cancellation.by': 'customer', 'cancellation.late': true }, { 'fakeReport.at': { $gt: new Date(now - FAKE_FOR) } }] })
      .select('customer status cancellation fakeReport').lean()
  ]);
  return Object.fromEntries(ids.map((id) => {
    const forgiven = +(users.find((u) => String(u._id) === String(id))?.bookingPause?.forgivenAt || 0);
    const mine = jobs.filter((j) => String(j.customer) === String(id));
    const fake = mine.some((j) => ['open', 'confirmed'].includes(j.fakeReport?.status) && j.fakeReport.at > forgiven && now - j.fakeReport.at < FAKE_FOR);
    const late = mine.filter((j) => j.cancellation?.by === 'customer' && j.cancellation.late && j.cancellation.at > forgiven && now - j.cancellation.at < COUNT_FOR).length;
    return [String(id), { finished: mine.filter((j) => j.status === 'completed').length, warning: fake ? 'fake' : late > 1 ? 'late' : null }];
  }));
};

/** Part of a User query that leaves out paused accounts. */
const notPaused = async () => ((await Settings.current()).cancelLimit > 0 ? { 'bookingPause.until': { $not: { $gt: new Date() } } }
  : { $nor: [{ 'bookingPause.until': { $gt: new Date() }, 'bookingPause.reason': { $in: ['fake', 'review', 'rating'] } }] });

// ---- Repair guarantee ----
const NO_GUARANTEE = { problem: ['battery', 'fuel', 'tow'], fixedJob: ['jump_start', 'checkup'] }; // help that isn't a repair

/** Until when a job finished now is covered, or null. */
const guaranteeUntil = async (job, now = Date.now()) => {
  if (job.visitOnly || job.guaranteeOf || job.serviceType === 'tow' || NO_GUARANTEE.problem.includes(job.problem) || NO_GUARANTEE.fixedJob.includes(job.fixedJob)) return null;
  const { guaranteeDays } = await Settings.current();
  return guaranteeDays > 0 ? new Date(now + guaranteeDays * DAY) : null;
};

const ANSWER_WITHIN = 48 * HOUR;

/** The mechanic won't or can't come: an admin decides. */
const toAdmin = async (job, why) => {
  const Dispute = require('../models/Dispute');
  if (await Dispute.exists({ kind: 'service', ref: job._id, status: 'open' })) return;
  await Dispute.create({
    customer: job.customer, kind: 'service', ref: job._id, reason: 'not_fixed',
    details: `Repair guarantee. ${why} The customer said: ${job.guarantee.claim.details}`.slice(0, 2000)
  });
  require('../services/pushService').toUser(job.customer, {
    title: say('We’re looking into your free repair'), body: say('Your mechanic can’t come, so our team will decide what happens next and tell you.'),
    url: `/track/${job._id}`, tag: `guarantee-${job._id}`
  });
};

/** Free repairs nobody answered in two days go to an admin. */
const escalateGuarantees = async (now = Date.now()) => {
  const old = await ServiceRequest.find({ 'guarantee.claim.status': 'open', 'guarantee.claim.askedAt': { $lt: new Date(now - ANSWER_WITHIN) } }).limit(100);
  let sent = 0;
  for (const job of old) {
    const mine = await ServiceRequest.updateOne({ _id: job._id, 'guarantee.claim.status': 'open' }, { $set: { 'guarantee.claim.status': 'with_admin' } });
    if (!mine.modifiedCount) continue;
    await toAdmin(job, 'The mechanic didn’t answer within 48 hours.');
    sent += 1;
  }
  return sent;
};

const approvedExtras = (job) => (job.extras || []).filter((e) => e.status === 'approved');
const extrasTotal = (job) => approvedExtras(job).reduce((sum, e) => sum + e.amount, 0);

module.exports = {
  startCodeOf, checkStartCode, isLateCancel, cancelFee, cancelPreview, UNTIL_REVIEWED, afterLateCancel, pause, pauseOf, pausedUntil, pauseMessage, notPaused, FAKE_WAIT, FAKE_LIMIT, fakeReporters, afterFakeReport, customerRecords,
  guaranteeUntil, toAdmin, escalateGuarantees, approvedExtras, extrasTotal
};
