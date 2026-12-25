// models/KnownPrice.js — a price an admin heard from a local mechanic, for the price model to learn from.
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  job: { type: String, required: true },
  price: { type: Number, required: true, min: 100 },
  km: Number, // tows only
  coordinates: { type: [Number], required: true }, // [lat, lng]
  place: { type: String, maxlength: 200 },
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
schema.index({ createdAt: -1 });

module.exports = mongoose.model('KnownPrice', schema);
