const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema({
  sparePart: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SparePart',
    required: true
  },
  supplier: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Supplier',
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 0
  },
  reservedQuantity: {
    type: Number,
    default: 0,
    min: 0
  },
  availableQuantity: {
    type: Number,
    default: function() {
      return this.quantity - this.reservedQuantity;
    }
  },
  minStockLevel: {
    type: Number,
    required: true,
    min: 0
  },
  maxStockLevel: {
    type: Number,
    required: true,
    min: 0
  },
  reorderPoint: {
    type: Number,
    required: true,
    min: 0
  },
  reorderQuantity: {
    type: Number,
    required: true,
    min: 0
  },
  costPrice: {
    type: Number,
    required: true,
    min: 0
  },
  sellingPrice: {
    type: Number,
    required: true,
    min: 0
  },
  location: {
    warehouse: String,
    aisle: String,
    shelf: String,
    bin: String
  },
  batchNumber: String,
  expiryDate: Date,
  lastRestocked: Date,
  lastSold: Date,
  status: {
    type: String,
    enum: ['in_stock', 'low_stock', 'out_of_stock', 'discontinued'],
    default: 'in_stock'
  },
  notes: String,
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
inventorySchema.index({ sparePart: 1, supplier: 1 });
inventorySchema.index({ status: 1 });
inventorySchema.index({ 'location.warehouse': 1 });

// Virtual for stock status
inventorySchema.virtual('stockStatus').get(function() {
  if (this.quantity <= 0) return 'out_of_stock';
  if (this.quantity <= this.reorderPoint) return 'low_stock';
  return 'in_stock';
});

// Method to check if reorder is needed
inventorySchema.methods.needsReorder = function() {
  return this.quantity <= this.reorderPoint;
};

// Method to reserve quantity
inventorySchema.methods.reserveQuantity = function(quantity) {
  if (this.availableQuantity >= quantity) {
    this.reservedQuantity += quantity;
    return true;
  }
  return false;
};

// Method to release reserved quantity
inventorySchema.methods.releaseQuantity = function(quantity) {
  this.reservedQuantity = Math.max(0, this.reservedQuantity - quantity);
};

// Method to sell quantity
inventorySchema.methods.sellQuantity = function(quantity) {
  if (this.availableQuantity >= quantity) {
    this.quantity -= quantity;
    this.lastSold = new Date();
    return true;
  }
  return false;
};

// Method to restock quantity
inventorySchema.methods.restockQuantity = function(quantity, costPrice) {
  this.quantity += quantity;
  this.costPrice = costPrice || this.costPrice;
  this.lastRestocked = new Date();
};

// Pre-save middleware to update available quantity
inventorySchema.pre('save', function(next) {
  this.availableQuantity = this.quantity - this.reservedQuantity;
  
  // Update status based on quantity
  if (this.quantity <= 0) {
    this.status = 'out_of_stock';
  } else if (this.quantity <= this.reorderPoint) {
    this.status = 'low_stock';
  } else {
    this.status = 'in_stock';
  }
  
  next();
});

module.exports = mongoose.model('Inventory', inventorySchema);

