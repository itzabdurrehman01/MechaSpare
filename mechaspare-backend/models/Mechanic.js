const mongoose = require('mongoose');

const mechanicSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  licenseNumber: {
    type: String,
    required: [true, 'License number is required'],
    unique: true
  },
  // Private: only the owner and admins are ever sent this.
  cnicNumber: { type: String, select: false },
  specialties: [{
    type: String,
    enum: ['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'AC', 'General', 'Towing'] // Towing = has a tow truck
  }],
  vehicleTypes: { type: [String], enum: ['car', 'suv', 'van', 'truck', 'motorcycle', 'rickshaw'], default: undefined }, // none = all
  workshop: { address: { type: String, trim: true, maxlength: 200 }, coordinates: { type: [Number], default: undefined } }, // [lat, lng]
  experience: {
    type: Number,
    required: [true, 'Years of experience is required'],
    min: [0, 'Experience cannot be negative']
  },
  hourlyRate: {
    type: Number,
    required: [true, 'Hourly rate is required'],
    min: [0, 'Hourly rate cannot be negative']
  },
  minPrice: {
    type: Number,
    required: [true, 'Minimum service price is required'],
    min: [0, 'Minimum price cannot be negative']
  },
  maxDistance: {
    type: Number,
    default: 50, // km
    min: [1, 'Maximum distance must be at least 1 km']
  },
  availability: {
    isAvailable: {
      type: Boolean,
      default: true
    },
    useHours: { type: Boolean, default: false }, // only get alerts in the hours and days below (Pakistan time)
    workingHours: {
      start: { type: String, default: '08:00' },
      end: { type: String, default: '20:00' }
    },
    workingDays: [{
      type: String,
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      default: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    }]
  },
  rating: {
    average: { type: Number, default: 0, min: 0, max: 5 },
    count: { type: Number, default: 0 }
  },
  reviews: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: String,
    tags: { type: [String], default: undefined },
    createdAt: { type: Date, default: Date.now }
  }],
  letDowns: { type: [Date], default: undefined }, // cancelled while a customer was waiting for them to arrive
  ratingWarnedAt: Date,
  // A live photo of the person, compared with their CNIC by an admin (utils/selfie.js). Newest last.
  selfies: { select: false, type: [{
    key: { type: String, required: true },
    prompt: String, // what they were asked to do in it, so an old photo can't be used
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    note: String,
    takenAt: { type: Date, default: Date.now },
    reviewedAt: Date
  }] },
  selfiePrompt: { text: { type: String, select: false }, at: { type: Date, select: false } },
  selfieGraceUntil: Date, // mechanics from before selfies existed have until then
  bookingLock: Date, // held for a moment while a job is given to them
  // ID checks: uploaded privately, reviewed by an admin (routes/mechanicDocs.js).
  idDocuments: [{
    type: { type: String, enum: ['cnic_front', 'cnic_back', 'license', 'work_demo', 'workshop', 'experience'], required: true },
    key: { type: String, required: true }, // private storage key
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    note: String, // admin's reason when rejected
    uploadedAt: { type: Date, default: Date.now },
    reviewedAt: Date
  }],
  // Photos of past work that customers see on the mechanic's profile.
  portfolio: [{
    url: { type: String, required: true },
    caption: { type: String, trim: true, maxlength: 80 },
    addedAt: { type: Date, default: Date.now }
  }],
  workSummary: { type: String, trim: true, maxlength: 500 }, // a repair they've done, in their words
  documents: {
    cnic: String,
    license: String,
    vehicleRegistration: String,
    insurance: String
  },
  vehicle: {
    make: String,
    model: String,
    year: Number,
    color: String,
    plateNumber: String
  },
  bankDetails: {
    accountNumber: String,
    bankName: String,
    branchCode: String,
    accountTitle: String
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  verificationStatus: {
    type: String,
    // draft: started but not sent. Only 'approved' makes the account a mechanic (utils/mechanicRole.js).
    enum: ['draft', 'pending', 'approved', 'rejected'],
    default: 'pending'
  },
  rejectionReason: String,
  submittedAt: Date,
  isActive: {
    type: Boolean,
    default: true
  },
  totalJobs: {
    type: Number,
    default: 0
  },
  completedJobs: {
    type: Number,
    default: 0
  },
  earnings: {
    total: { type: Number, default: 0 },
    pending: { type: Number, default: 0 },
    paid: { type: Number, default: 0 }
  }
}, {
  timestamps: true
});

// Index for location-based queries
mechanicSchema.index({ 'availability.isAvailable': 1 });
// One application per person.
mechanicSchema.index({ cnicNumber: 1 }, { unique: true, partialFilterExpression: { cnicNumber: { $type: 'string' } } });

const RATED_JOBS = 100; // older ratings stop counting
const LET_DOWN = 0.1; // stars lost for each time in the last 30 days, up to half a star

mechanicSchema.methods.updateRating = function() {
  if (!this.reviews.length) return;
  const last = this.reviews.slice(-RATED_JOBS);
  const recent = (this.letDowns || []).filter((d) => Date.now() - d < 30 * 86400_000).length;
  const average = last.reduce((sum, review) => sum + review.rating, 0) / last.length;
  this.rating.average = Math.max(1, average - Math.min(0.5, recent * LET_DOWN));
  this.rating.count = this.reviews.length;
};

module.exports = mongoose.model('Mechanic', mechanicSchema);
