// models/PhoneCode.js
// One-time codes texted to confirm a phone number. Deleted automatically after expiry.

const mongoose = require('mongoose');

const phoneCodeSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  phone: { type: String, required: true, index: true }, // +92 format
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true }
}, { timestamps: true });

// MongoDB removes documents once expiresAt passes.
phoneCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('PhoneCode', phoneCodeSchema);
