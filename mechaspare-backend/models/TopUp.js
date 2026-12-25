// models/TopUp.js
// A mechanic says they sent money to their wallet; an admin checks that it arrived.
const mongoose = require('mongoose');

const topUpSchema = new mongoose.Schema({
  mechanic: { type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic', required: true, index: true },
  amount: { type: Number, required: true, min: 100 }, // PKR
  account: { type: String, trim: true, maxlength: 60 }, // which of our accounts it went to
  reference: { type: String, required: true, trim: true, maxlength: 60 },
  status: { type: String, enum: ['requested', 'received', 'rejected'], default: 'requested', index: true },
  note: { type: String, trim: true, maxlength: 300 },
  decidedAt: Date,
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

// One waiting at a time, and a transfer can only be used once.
topUpSchema.index({ mechanic: 1 }, { unique: true, partialFilterExpression: { status: 'requested' }, name: 'one_open_topup' });

module.exports = mongoose.model('TopUp', topUpSchema);
