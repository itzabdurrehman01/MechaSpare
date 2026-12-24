// models/Payout.js
// A mechanic asking for the money customers paid online, and the transfer that settled it.
const mongoose = require('mongoose');

const payoutSchema = new mongoose.Schema({
  mechanic: { type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic', required: true, index: true },
  amount: { type: Number, required: true, min: 1 }, // PKR
  status: { type: String, enum: ['requested', 'paid', 'rejected'], default: 'requested', index: true },
  // Copied when asked for, so a later change of account can't redirect money already being sent.
  bank: { bankName: String, accountTitle: String, accountNumber: String, branchCode: String },
  reference: { type: String, trim: true, maxlength: 80 }, // the transfer's reference
  note: { type: String, trim: true, maxlength: 500 },     // why it was turned down
  decidedAt: Date,
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

// One open request per mechanic, even if the button is pressed twice at once.
payoutSchema.index({ mechanic: 1 }, { unique: true, partialFilterExpression: { status: 'requested' }, name: 'one_open_request' });

module.exports = mongoose.model('Payout', payoutSchema);
