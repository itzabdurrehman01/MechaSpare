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
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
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
  verificationToken: String,
  resetPasswordToken: String,
  resetPasswordExpire: Date,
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
  twoFactorBackupCodes: [{
    code: String,
    used: { type: Boolean, default: false }
  }],
  twoFactorRecoveryCodes: [{
    code: String,
    used: { type: Boolean, default: false }
  }],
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
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Ensure invalid/empty location is not saved for non-mechanics
userSchema.pre('validate', function(next) {
  const hasCoords = this.location && Array.isArray(this.location.coordinates) && this.location.coordinates.length === 2;
  if (!hasCoords) {
    // Unset entire location so 2dsphere index ignores this doc
    this.location = undefined;
  } else if (!this.location.type) {
    // If coordinates exist but type not set, set to Point
    this.location.type = 'Point';
  }
  next();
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
  return userObject;
};

module.exports = mongoose.model('User', userSchema);
