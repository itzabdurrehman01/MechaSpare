// models/JobRun.js
// When each background job last ran, for hosts where several servers share the work.
const mongoose = require('mongoose');

module.exports = mongoose.model('JobRun', new mongoose.Schema({
  _id: String, // the job's name
  ranAt: { type: Date, required: true }
}, { versionKey: false }));
