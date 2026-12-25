// models/Payment.js
// One online payment attempt for a mechanic job or a parts order.

const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  kind: { type: String, enum: ['service', 'order'], required: true },
  ref: { type: mongoose.Schema.Types.ObjectId, required: true, index: true }, // ServiceRequest or Order id
  provider: { type: String, enum: ['jazzcash', 'easypaisa', 'card', 'sandbox'], required: true },
  amount: { type: Number, required: true, min: 1 }, // PKR
  tip: { type: Number, default: 0, min: 0 }, // part of amount; MechaSpare takes no fee on it
  currency: { type: String, default: 'PKR' },
  // Our reference sent to the provider; unique so a callback can't be replayed onto another payment.
  reference: { type: String, required: true, unique: true },
  status: { type: String, enum: ['initiated', 'pending', 'paid', 'failed', 'cancelled', 'refunded'], default: 'initiated', index: true },
  providerRef: String,      // the provider's transaction id
  returnOrigin: String,     // website or app address to come back to (checked against CORS origins)
  failureReason: String,
  paidAt: Date,
  feePercent: Number,       // MechaSpare's fee when the customer paid (mechanic jobs)
  refund: {
    amount: Number,
    reason: String,
    at: Date,
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    providerRef: String
  },
  log: [{ at: { type: Date, default: Date.now }, event: String, data: mongoose.Schema.Types.Mixed }]
}, { timestamps: true });

module.exports = mongoose.model('Payment', paymentSchema);
