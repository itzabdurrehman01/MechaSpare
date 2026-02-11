const mongoose = require('mongoose');

const insuranceSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  policyNumber: {
    type: String,
    required: true,
    unique: true
  },
  insuranceCompany: {
    type: String,
    required: true,
    enum: ['EFU', 'Jubilee', 'Adamjee', 'Takaful', 'Pak-Qatar', 'Other']
  },
  policyType: {
    type: String,
    enum: ['comprehensive', 'third_party', 'act_only'],
    required: true
  },
  vehicle: {
    make: { type: String, required: true },
    model: { type: String, required: true },
    year: { type: Number, required: true },
    engineNumber: String,
    chassisNumber: String,
    registrationNumber: { type: String, required: true }
  },
  coverage: {
    sumInsured: { type: Number, required: true },
    deductible: { type: Number, default: 0 },
    coverageStartDate: { type: Date, required: true },
    coverageEndDate: { type: Date, required: true },
    isActive: { type: Boolean, default: true }
  },
  claims: [{
    claimNumber: String,
    claimDate: Date,
    incidentDate: Date,
    incidentDescription: String,
    claimAmount: Number,
    approvedAmount: Number,
    status: {
      type: String,
      enum: ['submitted', 'under_review', 'approved', 'rejected', 'paid'],
      default: 'submitted'
    },
    documents: [String],
    adjusterNotes: String,
    settlementDate: Date
  }],
  documents: {
    policyDocument: String,
    premiumReceipt: String,
    vehicleRegistration: String,
    drivingLicense: String
  },
  premium: {
    amount: { type: Number, required: true },
    frequency: { type: String, enum: ['monthly', 'quarterly', 'yearly'], default: 'yearly' },
    nextDueDate: Date,
    lastPaidDate: Date,
    paymentStatus: {
      type: String,
      enum: ['paid', 'pending', 'overdue'],
      default: 'pending'
    }
  },
  contactInfo: {
    agentName: String,
    agentPhone: String,
    agentEmail: String,
    companyPhone: String,
    companyEmail: String
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  verificationDate: Date,
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

const claimSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  insurance: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Insurance',
    required: true
  },
  serviceRequest: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ServiceRequest'
  },
  claimNumber: {
    type: String,
    unique: true,
    required: true
  },
  claimType: {
    type: String,
    enum: ['roadside_assistance', 'repair', 'towing', 'emergency'],
    required: true
  },
  incidentDetails: {
    date: { type: Date, required: true },
    time: String,
    location: {
      address: String,
      coordinates: [Number],
      city: String,
      province: String
    },
    description: { type: String, required: true },
    cause: String,
    damageDescription: String,
    estimatedCost: Number
  },
  status: {
    type: String,
    enum: ['submitted', 'under_review', 'approved', 'rejected', 'in_progress', 'completed'],
    default: 'submitted'
  },
  documents: [{
    type: { type: String, required: true },
    url: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now() }
  }],
  photos: [{
    url: String,
    description: String,
    uploadedAt: { type: Date, default: Date.now() }
  }],
  assessment: {
    assessorName: String,
    assessorPhone: String,
    assessmentDate: Date,
    assessmentNotes: String,
    approvedAmount: Number,
    deductible: Number,
    netAmount: Number
  },
  payment: {
    method: String,
    amount: Number,
    paidAt: Date,
    transactionId: String,
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed'],
      default: 'pending'
    }
  },
  timeline: [{
    status: String,
    description: String,
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedAt: { type: Date, default: Date.now() }
  }],
  notes: String,
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
insuranceSchema.index({ user: 1 });
insuranceSchema.index({ policyNumber: 1 });
insuranceSchema.index({ 'coverage.coverageEndDate': 1 });
insuranceSchema.index({ 'premium.paymentStatus': 1 });

claimSchema.index({ user: 1 });
claimSchema.index({ insurance: 1 });
claimSchema.index({ claimNumber: 1 });
claimSchema.index({ status: 1 });
claimSchema.index({ 'incidentDetails.date': -1 });

// Pre-save middleware to generate claim number
claimSchema.pre('save', async function(next) {
  if (this.isNew && !this.claimNumber) {
    const count = await this.constructor.countDocuments();
    this.claimNumber = `CLM-${String(count + 1).padStart(6, '0')}`;
  }
  next();
});

// Method to check if insurance is active
insuranceSchema.methods.isActive = function() {
  const now = new Date();
  return this.coverage.isActive && 
         this.coverage.coverageEndDate > now && 
         this.premium.paymentStatus === 'paid';
};

// Method to calculate claim eligibility
insuranceSchema.methods.isEligibleForClaim = function(claimType, amount) {
  if (!this.isActive()) return false;
  
  // Check if claim type is covered
  const coverageTypes = {
    comprehensive: ['roadside_assistance', 'repair', 'towing', 'emergency'],
    third_party: ['roadside_assistance', 'towing'],
    act_only: ['roadside_assistance']
  };
  
  if (!coverageTypes[this.policyType].includes(claimType)) {
    return false;
  }
  
  // Check if amount is within coverage
  return amount <= this.coverage.sumInsured;
};

// Method to submit claim
claimSchema.methods.submitClaim = function() {
  this.status = 'submitted';
  this.timeline.push({
    status: 'submitted',
    description: 'Claim submitted for review',
    updatedAt: new Date()
  });
};

// Method to approve claim
claimSchema.methods.approveClaim = function(approvedAmount, assessorName, assessorPhone) {
  this.status = 'approved';
  this.assessment = {
    assessorName,
    assessorPhone,
    assessmentDate: new Date(),
    approvedAmount
  };
  this.timeline.push({
    status: 'approved',
    description: `Claim approved for PKR ${approvedAmount}`,
    updatedAt: new Date()
  });
};

// Method to reject claim
claimSchema.methods.rejectClaim = function(reason) {
  this.status = 'rejected';
  this.timeline.push({
    status: 'rejected',
    description: `Claim rejected: ${reason}`,
    updatedAt: new Date()
  });
};

// Method to process payment
claimSchema.methods.processPayment = function(amount, method, transactionId) {
  this.payment = {
    method,
    amount,
    paidAt: new Date(),
    transactionId,
    status: 'paid'
  };
  this.status = 'completed';
  this.timeline.push({
    status: 'completed',
    description: `Payment processed: PKR ${amount}`,
    updatedAt: new Date()
  });
};

// Static method to get claim statistics
claimSchema.statics.getClaimStatistics = async function(filters = {}) {
  const matchStage = {};
  
  if (filters.dateFrom && filters.dateTo) {
    matchStage.createdAt = {
      $gte: new Date(filters.dateFrom),
      $lte: new Date(filters.dateTo)
    };
  }
  
  if (filters.status) {
    matchStage.status = filters.status;
  }

  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalClaims: { $sum: 1 },
        approvedClaims: {
          $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] }
        },
        rejectedClaims: {
          $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] }
        },
        pendingClaims: {
          $sum: { $cond: [{ $in: ['$status', ['submitted', 'under_review']] }, 1, 0] }
        },
        totalClaimAmount: { $sum: '$incidentDetails.estimatedCost' },
        totalApprovedAmount: { $sum: '$assessment.approvedAmount' },
        averageProcessingTime: {
          $avg: {
            $cond: [
              { $ne: ['$payment.paidAt', null] },
              {
                $divide: [
                  { $subtract: ['$payment.paidAt', '$createdAt'] },
                  1000 * 60 * 60 * 24 // Convert to days
                ]
              },
              null
            ]
          }
        }
      }
    }
  ]);

  return stats[0] || {
    totalClaims: 0,
    approvedClaims: 0,
    rejectedClaims: 0,
    pendingClaims: 0,
    totalClaimAmount: 0,
    totalApprovedAmount: 0,
    averageProcessingTime: 0
  };
};

module.exports = {
  Insurance: mongoose.model('Insurance', insuranceSchema),
  Claim: mongoose.model('Claim', claimSchema)
};

