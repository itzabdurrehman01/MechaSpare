const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Supplier name is required'],
    trim: true,
    maxlength: [100, 'Supplier name cannot exceed 100 characters']
  },
  contactPerson: {
    type: String,
    required: [true, 'Contact person is required'],
    trim: true,
    maxlength: [50, 'Contact person name cannot exceed 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    match: [/^(\+92|0)?[0-9]{10}$/, 'Please enter a valid Pakistani phone number']
  },
  address: {
    street: String,
    city: { type: String, required: true },
    province: { type: String, required: true },
    postalCode: String,
    country: { type: String, default: 'Pakistan' }
  },
  businessInfo: {
    registrationNumber: String,
    taxNumber: String,
    businessType: {
      type: String,
      enum: ['manufacturer', 'distributor', 'retailer', 'wholesaler'],
      required: true
    },
    establishedYear: Number
  },
  paymentTerms: {
    creditLimit: { type: Number, default: 0 },
    paymentDays: { type: Number, default: 30 },
    currency: { type: String, default: 'PKR' }
  },
  categories: [{
    type: String,
    enum: ['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'Tyres', 'Body', 'Interior', 'Exterior']
  }],
  brands: [String],
  rating: {
    average: { type: Number, default: 0, min: 0, max: 5 },
    count: { type: Number, default: 0 }
  },
  reviews: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: String,
    createdAt: { type: Date, default: Date.now }
  }],
  documents: {
    registrationCertificate: String,
    taxCertificate: String,
    qualityCertificates: [String]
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
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  notes: String
}, {
  timestamps: true
});

// Indexes
supplierSchema.index({ name: 'text', email: 'text' });
supplierSchema.index({ 'businessInfo.businessType': 1 });
supplierSchema.index({ categories: 1 });
supplierSchema.index({ isVerified: 1 });
supplierSchema.index({ isActive: 1 });

// Method to update rating
supplierSchema.methods.updateRating = function() {
  if (this.reviews.length > 0) {
    const totalRating = this.reviews.reduce((sum, review) => sum + review.rating, 0);
    this.rating.average = totalRating / this.reviews.length;
    this.rating.count = this.reviews.length;
  }
};

module.exports = mongoose.model('Supplier', supplierSchema);

