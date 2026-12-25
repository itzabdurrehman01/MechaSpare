// models/WalletEntry.js
// One movement in a mechanic's wallet. Rows are only ever added: a mistake is put
// right with another row, and the balance is always worked out from all of them.
const mongoose = require('mongoose');

const walletEntrySchema = new mongoose.Schema({
  mechanic: { type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic', required: true, index: true },
  // topup: money sent to MechaSpare. commission: our fee on a job paid in cash.
  // fee_out: collected a cancellation fee that belongs to another mechanic. fee_in: that fee reaching them.
  type: { type: String, enum: ['topup', 'commission', 'fee_out', 'fee_in', 'adjustment'], required: true },
  amount: { type: Number, required: true }, // PKR, minus for money taken off
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceRequest' },
  note: { type: String, trim: true, maxlength: 300 },
  key: { type: String, required: true, unique: true }, // so the same event is never written twice
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: { createdAt: true, updatedAt: false } });

const never = () => { throw new Error('Wallet rows can’t be changed. Add another one.'); };
['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace'].forEach((op) => walletEntrySchema.pre(op, never));
walletEntrySchema.pre('save', function onlyNew() { if (!this.isNew) never(); });

module.exports = mongoose.model('WalletEntry', walletEntrySchema);
