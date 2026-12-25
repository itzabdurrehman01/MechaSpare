// models/CarMileage.js
// What a customer last read on their car's odometer, to tell when a service is due.
const mongoose = require('mongoose');

const carMileageSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  vehicle: { type: String, trim: true, maxlength: 60, required: true }, // "Suzuki Mehran 2015"
  readings: [{ _id: false, km: { type: Number, required: true, min: 0 }, at: { type: Date, default: Date.now } }] // oldest first
}, { timestamps: true });
carMileageSchema.index({ user: 1, vehicle: 1 }, { unique: true });

module.exports = mongoose.model('CarMileage', carMileageSchema);
