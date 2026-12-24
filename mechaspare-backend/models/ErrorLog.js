// models/ErrorLog.js
// Problems the server or the website ran into. The same problem is one entry with a count.
const mongoose = require('mongoose');

const errorLogSchema = new mongoose.Schema({
  fingerprint: { type: String, required: true, unique: true },
  source: { type: String, enum: ['server', 'website', 'email'], required: true },
  message: { type: String, required: true },
  where: String,
  stack: String,
  count: { type: Number, default: 0 },
  firstAt: { type: Date, default: Date.now },
  lastAt: { type: Date, default: Date.now, index: { expireAfterSeconds: 30 * 24 * 3600 } }, // forgotten after 30 quiet days
  alertedAt: Date,
  resolved: { type: Boolean, default: false }
});

module.exports = mongoose.model('ErrorLog', errorLogSchema);
