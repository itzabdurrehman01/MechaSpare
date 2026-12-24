// models/UploadPart.js
// Pieces of a large file on their way in. Joined and removed when the last one arrives.
const mongoose = require('mongoose');

const uploadPartSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, required: true },
  upload: { type: String, required: true },
  part: { type: Number, required: true },
  data: { type: Buffer, required: true },
  createdAt: { type: Date, default: Date.now, expires: 3600 } // unfinished uploads go after an hour
}, { versionKey: false });
uploadPartSchema.index({ owner: 1, upload: 1, part: 1 }, { unique: true });

module.exports = mongoose.model('UploadPart', uploadPartSchema);
