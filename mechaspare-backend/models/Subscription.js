const mongoose = require('mongoose');

const subscriptionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  plan: {
    type: String,
    enum: ['basic', 'premium', 'professional'],
    required: true
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'cancelled', 'expired', 'pending'],
    default: 'pending'
  },
  stripeSubscriptionId: String,
  stripeCustomerId: String,
  currentPeriodStart: Date,
  currentPeriodEnd: Date,
  cancelAtPeriodEnd: {
    type: Boolean,
    default: false
  },
  cancelledAt: Date,
  trialStart: Date,
  trialEnd: Date,
  features: {
    maxServiceRequests: { type: Number, default: 5 },
    prioritySupport: { type: Boolean, default: false },
    advancedAnalytics: { type: Boolean, default: false },
    customBranding: { type: Boolean, default: false },
    apiAccess: { type: Boolean, default: false },
    whiteLabel: { type: Boolean, default: false }
  },
  pricing: {
    monthly: Number,
    yearly: Number,
    currency: { type: String, default: 'PKR' }
  },
  billingCycle: {
    type: String,
    enum: ['monthly', 'yearly'],
    default: 'monthly'
  },
  nextBillingDate: Date,
  paymentMethod: String,
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

const loyaltySchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  points: {
    type: Number,
    default: 0,
    min: 0
  },
  tier: {
    type: String,
    enum: ['bronze', 'silver', 'gold', 'platinum'],
    default: 'bronze'
  },
  totalSpent: {
    type: Number,
    default: 0,
    min: 0
  },
  totalOrders: {
    type: Number,
    default: 0,
    min: 0
  },
  totalServices: {
    type: Number,
    default: 0,
    min: 0
  },
  referralCode: {
    type: String,
    unique: true,
    required: true
  },
  referredBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  referrals: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    pointsEarned: Number,
    referredAt: Date
  }],
  rewards: [{
    type: {
      type: String,
      enum: ['discount', 'free_service', 'points_bonus', 'cashback'],
      required: true
    },
    value: Number,
    description: String,
    expiresAt: Date,
    usedAt: Date,
    isUsed: { type: Boolean, default: false }
  }],
  transactions: [{
    type: {
      type: String,
      enum: ['earned', 'redeemed', 'expired', 'bonus'],
      required: true
    },
    points: Number,
    description: String,
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceRequest' },
    createdAt: { type: Date, default: Date.now() }
  }],
  lastActivity: Date,
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Subscription indexes
subscriptionSchema.index({ user: 1 });
subscriptionSchema.index({ status: 1 });
subscriptionSchema.index({ plan: 1 });
subscriptionSchema.index({ stripeSubscriptionId: 1 });

// Loyalty indexes
loyaltySchema.index({ user: 1 });
loyaltySchema.index({ tier: 1 });
loyaltySchema.index({ referralCode: 1 });
loyaltySchema.index({ points: -1 });

// Generate referral code
loyaltySchema.pre('save', function(next) {
  if (this.isNew && !this.referralCode) {
    this.referralCode = this.generateReferralCode();
  }
  next();
});

// Generate unique referral code
loyaltySchema.methods.generateReferralCode = function() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

// Add points
loyaltySchema.methods.addPoints = function(points, description, orderId = null, serviceId = null) {
  this.points += points;
  this.transactions.push({
    type: 'earned',
    points,
    description,
    orderId,
    serviceId
  });
  this.lastActivity = new Date();
  this.updateTier();
};

// Redeem points
loyaltySchema.methods.redeemPoints = function(points, description) {
  if (this.points >= points) {
    this.points -= points;
    this.transactions.push({
      type: 'redeemed',
      points: -points,
      description
    });
    this.lastActivity = new Date();
    return true;
  }
  return false;
};

// Update tier based on total spent
loyaltySchema.methods.updateTier = function() {
  if (this.totalSpent >= 100000) {
    this.tier = 'platinum';
  } else if (this.totalSpent >= 50000) {
    this.tier = 'gold';
  } else if (this.totalSpent >= 20000) {
    this.tier = 'silver';
  } else {
    this.tier = 'bronze';
  }
};

// Get tier benefits
loyaltySchema.methods.getTierBenefits = function() {
  const benefits = {
    bronze: {
      discountPercentage: 0,
      freeDeliveryThreshold: 5000,
      prioritySupport: false,
      birthdayReward: 100
    },
    silver: {
      discountPercentage: 5,
      freeDeliveryThreshold: 3000,
      prioritySupport: true,
      birthdayReward: 200
    },
    gold: {
      discountPercentage: 10,
      freeDeliveryThreshold: 2000,
      prioritySupport: true,
      birthdayReward: 500,
      exclusiveOffers: true
    },
    platinum: {
      discountPercentage: 15,
      freeDeliveryThreshold: 0,
      prioritySupport: true,
      birthdayReward: 1000,
      exclusiveOffers: true,
      conciergeService: true
    }
  };
  
  return benefits[this.tier];
};

// Calculate points for purchase
loyaltySchema.methods.calculatePointsForPurchase = function(amount) {
  const tierMultiplier = {
    bronze: 1,
    silver: 1.2,
    gold: 1.5,
    platinum: 2
  };
  
  const basePoints = Math.floor(amount / 100); // 1 point per 100 PKR
  return Math.floor(basePoints * tierMultiplier[this.tier]);
};

// Add referral
loyaltySchema.methods.addReferral = function(referredUserId) {
  const referralPoints = 500; // Points for successful referral
  
  this.referrals.push({
    user: referredUserId,
    pointsEarned: referralPoints,
    referredAt: new Date()
  });
  
  this.addPoints(referralPoints, 'Referral bonus');
};

// Static method to get leaderboard
loyaltySchema.statics.getLeaderboard = async function(limit = 10) {
  return this.find({ isActive: true })
    .populate('user', 'name email avatar')
    .sort({ points: -1 })
    .limit(limit)
    .select('user points tier totalSpent');
};

// Static method to get tier statistics
loyaltySchema.statics.getTierStatistics = async function() {
  return this.aggregate([
    { $match: { isActive: true } },
    {
      $group: {
        _id: '$tier',
        count: { $sum: 1 },
        totalPoints: { $sum: '$points' },
        averagePoints: { $avg: '$points' },
        totalSpent: { $sum: '$totalSpent' }
      }
    },
    { $sort: { _id: 1 } }
  ]);
};

module.exports = {
  Subscription: mongoose.model('Subscription', subscriptionSchema),
  Loyalty: mongoose.model('Loyalty', loyaltySchema)
};

