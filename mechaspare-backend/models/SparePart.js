const mongoose = require('mongoose');

const sparePartSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Part name is required'],
    trim: true,
    maxlength: [100, 'Part name cannot exceed 100 characters']
  },
  partNumber: {
    type: String,
    required: [true, 'Part number is required'],
    unique: true,
    trim: true
  },
  category: {
    type: String,
    required: [true, 'Category is required'],
    enum: ['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'Tyres', 'Body', 'Interior', 'Exterior']
  },
  brand: {
    type: String,
    required: [true, 'Brand is required'],
    trim: true
  },
  company: {
    type: String,
    required: [true, 'Company is required'],
    trim: true
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  price: {
    type: Number,
    required: [true, 'Price is required'],
    min: [0, 'Price cannot be negative']
  },
  oldPrice: {
    type: Number,
    min: [0, 'Old price cannot be negative']
  },
  stock: {
    type: Number,
    required: [true, 'Stock quantity is required'],
    min: [0, 'Stock cannot be negative'],
    default: 0
  },
  minStock: {
    type: Number,
    default: 5,
    min: [0, 'Minimum stock cannot be negative']
  },
  images: [{
    url: { type: String, required: true },
    alt: String,
    isPrimary: { type: Boolean, default: false }
  }],
  specifications: [{
    label: { type: String, required: true },
    value: { type: String, required: true }
  }],
  compatibility: [{
    make: { type: String, required: true },
    model: { type: String, required: true },
    year: { type: String, required: true }
  }],
  rating: {
    average: { type: Number, default: 0, min: 0, max: 5 },
    count: { type: Number, default: 0 }
  },
  reviews: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: String,
    verifiedPurchase: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now }
  }],
  supplier: {
    name: String,
    contact: String,
    address: String
  },
  warranty: {
    duration: { type: Number, default: 0 }, // in months
    type: { type: String, enum: ['manufacturer', 'seller'], default: 'manufacturer' }
  },
  dimensions: {
    length: Number,
    width: Number,
    height: Number,
    weight: Number,
    unit: { type: String, default: 'cm' }
  },
  tags: [String],
  isActive: {
    type: Boolean,
    default: true
  },
  isFeatured: {
    type: Boolean,
    default: false
  },
  seo: {
    metaTitle: String,
    metaDescription: String,
    keywords: [String]
  }
}, {
  timestamps: true
});

// Indexes for better query performance
sparePartSchema.index({ name: 'text', description: 'text', brand: 'text' });
sparePartSchema.index({ category: 1 });
sparePartSchema.index({ brand: 1 });
sparePartSchema.index({ price: 1 });
sparePartSchema.index({ rating: -1 });
sparePartSchema.index({ isActive: 1 });
sparePartSchema.index({ isFeatured: 1 });

// Method to update rating
sparePartSchema.methods.updateRating = function() {
  if (this.reviews.length > 0) {
    const totalRating = this.reviews.reduce((sum, review) => sum + review.rating, 0);
    this.rating.average = totalRating / this.reviews.length;
    this.rating.count = this.reviews.length;
  }
};

// Method to check if part is in stock
sparePartSchema.methods.isInStock = function() {
  return this.stock > 0;
};

// Method to check if stock is low
sparePartSchema.methods.isLowStock = function() {
  return this.stock <= this.minStock;
};

module.exports = mongoose.model('SparePart', sparePartSchema);
