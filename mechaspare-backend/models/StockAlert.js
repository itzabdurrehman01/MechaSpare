// models/StockAlert.js
// "Tell me when it's back in stock". Removed once the person has been told.
const mongoose = require('mongoose');

const stockAlertSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  part: { type: mongoose.Schema.Types.ObjectId, ref: 'SparePart', required: true, index: true }
}, { timestamps: true });
stockAlertSchema.index({ user: 1, part: 1 }, { unique: true });

module.exports = mongoose.model('StockAlert', stockAlertSchema);
