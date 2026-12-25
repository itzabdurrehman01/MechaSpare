// models/PartReturn.js
// A customer sends parts back. An admin agrees, checks them when they arrive, and pays the money back.
const mongoose = require('mongoose');

const partReturnSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: [{
    _id: false,
    part: { type: mongoose.Schema.Types.ObjectId, ref: 'SparePart', required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 }
  }],
  reason: { type: String, enum: ['doesnt_fit', 'wrong_part', 'damaged'], required: true },
  details: { type: String, trim: true, maxlength: 1000 },
  images: [String],
  status: { type: String, enum: ['requested', 'approved', 'refused', 'refunded', 'cancelled'], default: 'requested', index: true },
  // Set while it's waiting for someone. Lets the database refuse a second open return for one order.
  open: { type: Boolean, default: true },
  suggestedRefund: { type: Number, required: true, min: 0 },
  instructions: { type: String, trim: true, maxlength: 1000 }, // how to send the parts back
  note: { type: String, trim: true, maxlength: 1000 },         // why it was refused, or a word about the refund
  refund: { amount: Number, method: { type: String, enum: ['original', 'credit'] }, note: String, at: Date },
  restocked: Boolean,
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  decidedAt: Date
}, { timestamps: true });

partReturnSchema.index({ order: 1 }, { unique: true, partialFilterExpression: { open: true }, name: 'one_open_return_per_order' });

module.exports = mongoose.model('PartReturn', partReturnSchema);
