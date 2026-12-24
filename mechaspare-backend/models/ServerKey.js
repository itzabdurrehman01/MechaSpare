// models/ServerKey.js
// Keys the server makes for itself once and must keep between restarts.
const mongoose = require('mongoose');

module.exports = mongoose.model('ServerKey', new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  publicKey: { type: String, required: true },
  privateKey: { type: String, required: true, select: false }
}, { timestamps: true }));
