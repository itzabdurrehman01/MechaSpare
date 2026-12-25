const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  part: { type: mongoose.Schema.Types.ObjectId, ref: 'SparePart', required: true },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
  image: { type: String }
}, { _id: false });

const addressSchema = new mongoose.Schema({
  fullName: { type: String, required: true },
  phone: { type: String, required: true },
  addressLine1: { type: String, required: true },
  addressLine2: { type: String },
  city: { type: String, required: true },
  province: { type: String, required: true },
  postalCode: { type: String }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items: { type: [orderItemSchema], required: true },
  subtotal: { type: Number, required: true, min: 0 },
  shippingFee: { type: Number, required: true, min: 0, default: 0 },
  discount: { type: Number, required: true, min: 0, default: 0 },
  total: { type: Number, required: true, min: 0 },
  currency: { type: String, default: 'PKR' },
  shippingAddress: { type: addressSchema, required: true },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
  // cod = cash on delivery; transfer = sent to the shop's own account and checked by an admin;
  // the others are paid online. All but cod are paid before shipping.
  paymentMethod: { type: String, enum: ['cod', 'transfer', 'jazzcash', 'easypaisa', 'card', 'sandbox'], default: 'cod' },
  transfer: {
    reference: String,   // what the customer typed after sending it
    sentAt: Date,
    dueAt: Date          // cancelled after this if nothing was sent
  },
  promoCode: String,
  promoDiscount: { type: Number, default: 0 },
  creditUsed: { type: Number, default: 0 },
  // "Get it fitted": the customer wants a mechanic to install these parts.
  fitting: {
    requested: { type: Boolean, default: false },
    // Filled in when it was booked with the order, so one tap sends a mechanic once the parts arrive.
    price: Number,
    vehicle: { type: { make: String, model: String, year: Number }, default: undefined, _id: false },
    location: { type: { coordinates: [Number], address: String, city: String }, default: undefined, _id: false },
    serviceRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceRequest' }
  },
  orderStatus: { type: String, enum: ['pending', 'processing', 'shipped', 'delivered', 'cancelled'], default: 'pending' },
  deliveredAt: Date,
  refundedAmount: { type: Number, default: 0, min: 0 }, // everything given back so far
  notes: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);







