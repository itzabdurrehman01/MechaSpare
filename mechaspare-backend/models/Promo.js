// models/Promo.js
// Discount codes for parts orders.
const mongoose = require('mongoose');

const promoSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, match: /^[A-Z0-9-]{3,20}$/ },
  description: { type: String, trim: true, maxlength: 120 },
  type: { type: String, enum: ['percent', 'fixed'], required: true },
  value: { type: Number, required: true, min: 1 },          // percent (1-90) or PKR
  maxDiscount: { type: Number, min: 0 },                    // cap for percent codes
  minOrder: { type: Number, default: 0, min: 0 },
  usageLimit: { type: Number, min: 1 },                     // total uses; empty = unlimited
  perUserLimit: { type: Number, default: 1, min: 1 },
  usedCount: { type: Number, default: 0 },
  usedBy: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' }, at: { type: Date, default: Date.now } }],
  startsAt: Date,
  expiresAt: Date,
  active: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

/** Check a code for a person and order subtotal. Returns { promo, discount } or { error }. */
promoSchema.statics.evaluate = async function evaluate(code, userId, subtotal) {
  const promo = await this.findOne({ code: String(code || '').trim().toUpperCase() });
  const now = new Date();
  if (!promo || !promo.active) return { error: 'That code isn’t valid' };
  if (promo.startsAt && promo.startsAt > now) return { error: 'That code isn’t active yet' };
  if (promo.expiresAt && promo.expiresAt < now) return { error: 'That code has expired' };
  if (promo.usageLimit && promo.usedCount >= promo.usageLimit) return { error: 'That code has been used up' };
  if (subtotal < (promo.minOrder || 0)) return { error: `Spend at least PKR ${promo.minOrder.toLocaleString('en-US')} to use this code` };
  const mine = promo.usedBy.filter((u) => String(u.user) === String(userId)).length;
  if (mine >= (promo.perUserLimit || 1)) return { error: 'You’ve already used this code' };
  let discount = promo.type === 'percent' ? Math.round((subtotal * Math.min(promo.value, 90)) / 100) : promo.value;
  if (promo.type === 'percent' && promo.maxDiscount) discount = Math.min(discount, promo.maxDiscount);
  discount = Math.min(discount, subtotal);
  return { promo, discount };
};

module.exports = mongoose.model('Promo', promoSchema);
