// utils/wallet.js
//
// Money between MechaSpare and mechanics that isn't an online payment: our fee on
// cash jobs, top-ups, and cancellation fees that customers pay with their next job.
const WalletEntry = require('../models/WalletEntry');
const ServiceRequest = require('../models/ServiceRequest');
const Settings = require('../models/Settings');

/** Add a row. The same `key` is only written once. */
const add = async (row) => {
  if (!row.amount) return null;
  try { return await WalletEntry.create(row); } catch (err) { if (err.code === 11000) return null; throw err; }
};

const sumFor = async (mechanicId) => (await WalletEntry.aggregate([{ $match: { mechanic: mechanicId } }, { $group: { _id: null, sum: { $sum: '$amount' } } }]))[0]?.sum || 0;

const approved = (job, kind) => (job.extras || []).filter((e) => e.status === 'approved' && e.kind === kind).reduce((sum, e) => sum + e.amount, 0);
/** Collected for someone else, so it isn't this mechanic's earning. */
const feesIn = (job) => approved(job, 'fee');
/** What our fee is taken from: the work, not the parts. */
const labourOf = (job, paid) => Math.max(0, paid - approved(job, 'part') - feesIn(job));

/** What this customer still owes for cancelled jobs. */
const owedBy = (customer) => ServiceRequest.find({ customer, 'cancellation.fee.status': 'due' }).select('issue cancellation mechanic').sort({ 'cancellation.at': 1 }).limit(20);

/** The job is done: put the customer's old fees on this bill. Changes `job`; the caller saves it. */
const addOldFees = async (job) => {
  if (!(job.pricing.finalPrice > 0)) return;
  for (const old of await owedBy(job.customer._id || job.customer)) {
    if (String(old._id) === String(job._id)) continue;
    const mine = await ServiceRequest.updateOne({ _id: old._id, 'cancellation.fee.status': 'due' }, { $set: { 'cancellation.fee.status': 'collecting', 'cancellation.fee.job': job._id } });
    if (!mine.modifiedCount) continue;
    job.extras.push({ label: 'Fee for a job you cancelled', amount: old.cancellation.fee.amount, kind: 'fee', from: old._id, status: 'approved', answeredAt: new Date() });
    job.pricing.finalPrice += old.cancellation.fee.amount;
  }
};

/** The customer paid. `direct`: straight to the mechanic, so our fee comes out of their wallet. */
const jobPaid = async (job, { direct }) => {
  const mechanic = job.mechanic?._id || job.mechanic;
  if (!mechanic) return;
  const { commissionPercent } = await Settings.current();
  if (direct && commissionPercent > 0) {
    await add({ mechanic, type: 'commission', amount: -Math.round((labourOf(job, job.payment.amount) * commissionPercent) / 100), job: job._id, key: `commission:${job._id}`, note: `${commissionPercent}% of the work` });
  }
  for (const e of (job.extras || []).filter((x) => x.kind === 'fee' && x.status === 'approved' && x.from)) {
    const old = await ServiceRequest.findOneAndUpdate({ _id: e.from, 'cancellation.fee.status': 'collecting' }, { $set: { 'cancellation.fee.status': 'collected' } });
    if (!old || String(old.mechanic) === String(mechanic)) continue; // they already have it
    await add({ mechanic, type: 'fee_out', amount: -e.amount, job: job._id, key: `fee_out:${e.from}` });
    if (old.mechanic) await add({ mechanic: old.mechanic, type: 'fee_in', amount: e.amount, job: old._id, key: `fee_in:${e.from}` });
  }
};

module.exports = { add, sumFor, feesIn, labourOf, owedBy, addOldFees, jobPaid };
