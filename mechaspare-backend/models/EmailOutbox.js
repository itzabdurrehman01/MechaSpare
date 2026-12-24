// models/EmailOutbox.js
// Emails that couldn't be sent yet. They're tried again until they go out or expire.
const mongoose = require('mongoose');

const emailOutboxSchema = new mongoose.Schema({
  to: { type: String, required: true },
  subject: { type: String, required: true },
  html: { type: String, required: true },
  lastError: String,
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } }
}, { timestamps: true });

module.exports = mongoose.model('EmailOutbox', emailOutboxSchema);
