// models/Dispute.js
// A customer reports a problem with a job or an order; an admin resolves it.
const mongoose = require('mongoose');

const disputeSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  reportedBy: { type: String, enum: ['customer', 'mechanic'], default: 'customer' },
  froze: { type: Boolean, default: false }, // both accounts are stopped until this is settled
  kind: { type: String, enum: ['service', 'order'], required: true },
  ref: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  reason: { type: String, enum: ['not_fixed', 'overcharged', 'no_show', 'damage', 'behaviour', 'wrong_part', 'not_delivered', 'safety', 'other'], required: true },
  details: { type: String, trim: true, maxlength: 2000, required: true },
  status: { type: String, enum: ['open', 'resolved', 'rejected'], default: 'open', index: true },
  resolution: { type: String, trim: true, maxlength: 1000 },
  refund: {
    amount: Number,
    method: { type: String, enum: ['original', 'credit', 'none'] },
    at: Date
  },
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  resolvedAt: Date
}, { timestamps: true });

module.exports = mongoose.model('Dispute', disputeSchema);
