// models/PriceModel.js — what the price model has learned (one document).
const mongoose = require('mongoose');

module.exports = mongoose.model('PriceModel', new mongoose.Schema({
  _id: { type: String, default: 'current' },
  points: { type: [mongoose.Schema.Types.Mixed], default: [] }, // prices merged by job and area; no people in them
  params: mongoose.Schema.Types.Mixed,
  learnedFrom: { jobs: { type: Number, default: 0 }, offers: { type: Number, default: 0 }, known: { type: Number, default: 0 }, online: { type: Number, default: 0 } },
  accuracy: mongoose.Schema.Types.Mixed,
  trainedAt: Date
}, { minimize: false }));
