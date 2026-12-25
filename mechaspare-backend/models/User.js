const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [50, 'Name cannot be more than 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    match: [/^(\+92|0)?[0-9]{10}$/, 'Please enter a valid Pakistani phone number']
  },
  role: {
    type: String,
    enum: ['customer', 'mechanic', 'admin'],
    default: 'customer'
  },
  avatar: {
    type: String,
    default: null
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  // Signed up to be a mechanic. Only used to show admins who hasn't finished applying.
  wantsToBeMechanic: { type: Boolean, select: false },
  // Confirmed with a texted code (routes/phone.js). Reset when the number changes.
  phoneVerified: {
    type: Boolean,
    default: false
  },
  phoneVerifiedAt: Date,
  verificationToken: String,
  resetPasswordToken: String,
  resetPasswordExpire: Date,
  // The 6-digit code in the same email, for resetting inside the app (kept as a hash).
  resetPasswordCode: { type: String, select: false },
  resetPasswordTries: { type: Number, select: false },
  // The emailed one-time code for logging in without a password (kept as a hash).
  loginCode: { type: String, select: false },
  loginCodeExpire: { type: Date, select: false },
  loginCodeTries: { type: Number, select: false },
  loginCodeTriesReset: { type: Date, select: false }, // when the wrong tries are forgotten
  // Sign-ins from before this moment stop working (middleware/auth.js).
  passwordChangedAt: Date,
  // GeoJSON location. Optional for all users at registration
  location: {
    type: {
      type: String,
      enum: ['Point']
    },
    coordinates: {
      type: [Number],
      required: false,
      validate: {
        validator: function(v) {
          // If provided, must be a [lng, lat] pair
          return v == null || (Array.isArray(v) && v.length === 2 && v.every(n => typeof n === 'number'));
        },
        message: 'Coordinates must be an array of [longitude, latitude]'
      }
    },
    address: String,
    city: String,
    province: String
  },
  // Places the customer books from often (Home, Work...).
  savedPlaces: [{
    label: { type: String, trim: true, maxlength: 30, required: true },
    address: { type: String, trim: true, maxlength: 200 },
    city: String,
    province: String,
    coordinates: { type: [Number], validate: (v) => Array.isArray(v) && v.length === 2 } // [lat, lng]
  }],
  // Mechanics this customer liked; their offers are marked and listed first.
  favoriteMechanics: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic' }],
  // Invite friends: each side gets credit when the new customer finishes their first job or order.
  referralCode: { type: String, unique: true, sparse: true, uppercase: true },
  referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  referralRewarded: { type: Boolean, default: false },
  // MechaSpare credit in PKR, spent on parts orders.
  credit: { type: Number, default: 0, min: 0 },
  // How mechanics rated this customer (average of ServiceRequest.rating.mechanicRating).
  customerRating: {
    average: { type: Number, default: 0 },
    count: { type: Number, default: 0 }
  },
  // After several late cancellations or fake job reports (utils/jobRules.js).
  bookingPause: { until: Date, forgivenAt: Date, reason: { type: String, enum: ['late', 'fake', 'review', 'rating'] } },
  ban: { at: Date, reason: String, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' } }, // shut out by an admin
  // Who the emergency button offers to message, up to 5. The single contact below is from before.
  trustedContacts: { type: [{ _id: false, name: { type: String, trim: true, maxlength: 60 }, phone: { type: String, trim: true, maxlength: 20 } }], default: undefined },
  emergencyContact: { name: { type: String, trim: true, maxlength: 60 }, phone: { type: String, trim: true, maxlength: 20 } },
  preferences: {
    notifications: {
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: true },
      push: { type: Boolean, default: true }
    },
    language: { type: String, default: 'en' }
  },
  twoFactorEnabled: {
    type: Boolean,
    default: false
  },
  twoFactorSecret: {
    type: String,
    select: false
  },
  // Stored as hashes; each works once.
  twoFactorBackupCodes: {
    type: [{ code: String, used: { type: Boolean, default: false } }],
    default: undefined,
    select: false
  },
  twoFactorLastStep: { type: Number, select: false }, // so a code can't be used twice
  twoFactorFails: { type: Number, select: false },
  twoFactorLockedUntil: { type: Date, select: false },
  stripeCustomerId: String,
  subscription: {
    status: { type: String, enum: ['active', 'inactive', 'cancelled'], default: 'inactive' },
    plan: String,
    currentPeriodEnd: Date
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Index for location-based queries
userSchema.index({ location: '2dsphere' });

// Hash password before saving
userSchema.pre('save', async function() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, await bcrypt.genSalt(12));
});

// Ensure invalid/empty location is not saved for non-mechanics
userSchema.pre('validate', function() {
  const hasCoords = this.location && Array.isArray(this.location.coordinates) && this.location.coordinates.length === 2;
  if (!hasCoords) {
    // Unset entire location so 2dsphere index ignores this doc
    this.location = undefined;
  } else if (!this.location.type) {
    // If coordinates exist but type not set, set to Point
    this.location.type = 'Point';
  }
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Remove sensitive data when converting to JSON
userSchema.methods.toJSON = function() {
  const userObject = this.toObject();
  delete userObject.password;
  delete userObject.verificationToken;
  delete userObject.resetPasswordToken;
  delete userObject.resetPasswordExpire;
  ['loginCode', 'loginCodeExpire', 'loginCodeTries', 'loginCodeTriesReset', 'resetPasswordCode', 'resetPasswordTries', 'passwordChangedAt', 'twoFactorSecret', 'twoFactorBackupCodes', 'twoFactorLastStep', 'twoFactorFails', 'twoFactorLockedUntil'].forEach((k) => delete userObject[k]);
  return userObject;
};

module.exports = mongoose.model('User', userSchema);
