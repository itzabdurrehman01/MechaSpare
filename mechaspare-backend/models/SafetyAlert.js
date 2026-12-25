// models/SafetyAlert.js
// Someone pressed the emergency button during a job. Admins see these first.
const mongoose = require('mongoose');

const safetyAlertSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['customer', 'mechanic'], required: true },
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceRequest', required: true },
  coordinates: { type: [Number], default: undefined }, // [lat, lng]
  status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
  toldAdminsAt: Date,
  closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  closedAt: Date,
  note: { type: String, trim: true, maxlength: 500 }
}, { timestamps: true });

// One open alert for each person on a job.
safetyAlertSchema.index({ job: 1, user: 1 }, { unique: true, partialFilterExpression: { status: 'open' } });

module.exports = mongoose.model('SafetyAlert', safetyAlertSchema);
