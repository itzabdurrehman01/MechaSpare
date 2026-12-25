// models/Reminder.js
// "Remind me" notes for a customer's car (oil change, tuning, insurance...).
const mongoose = require('mongoose');

const reminderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  vehicle: { type: String, trim: true, maxlength: 60, required: true }, // "Suzuki Mehran 2015"
  title: { type: String, trim: true, maxlength: 80, required: true },
  dueDate: { type: Date, required: true, index: true },
  // Due at a mileage instead: dueDate is then our estimate of when the car gets there.
  dueKm: { type: Number, min: 0 },
  sentAt: Date
}, { timestamps: true });

module.exports = mongoose.model('Reminder', reminderSchema);
