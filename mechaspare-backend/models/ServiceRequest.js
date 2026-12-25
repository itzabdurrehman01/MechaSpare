const mongoose = require('mongoose');

const serviceRequestSchema = new mongoose.Schema({
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  mechanic: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Mechanic',
    default: null
  },
  status: {
    type: String,
    enum: ['pending', 'searching', 'assigned', 'accepted', 'on_the_way', 'arrived', 'in_progress', 'completed', 'cancelled'],
    default: 'pending'
  },
  serviceType: {
    type: String,
    enum: ['emergency', 'maintenance', 'repair', 'diagnostic', 'tow'],
    required: true
  },
  vehicle: {
    make: { type: String, required: true },
    model: { type: String, required: true },
    year: { type: Number, required: true },
    color: String,
    plateNumber: String,
    type: { type: String, enum: ['car', 'suv', 'van', 'truck', 'motorcycle', 'rickshaw'], default: 'car' },
    fuel: { type: String, enum: ['petrol', 'diesel', 'cng', 'hybrid', 'electric'] }
  },
  issue: {
    type: String,
    required: [true, 'Issue description is required'],
    maxlength: [500, 'Issue description cannot exceed 500 characters']
  },
  // Which problem was picked on the booking page (services/areaPrices.js has the list).
  problem: { type: String, maxlength: 20 },
  details: {
    type: String,
    maxlength: [1000, 'Details cannot exceed 1000 characters']
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number],
      required: true
    },
    address: String,
    city: String,
    province: String
  },
  landmark: { type: String, trim: true, maxlength: 120 }, // what to look for: "next to the Shell pump"
  voiceNote: String, // the customer describing the problem
  // Where the work is done. 'workshop': the customer brings the car to the mechanic.
  place: { type: String, enum: ['roadside', 'home', 'workshop'], default: 'roadside' },
  pricing: {
    customerOffer: { type: Number, required: true },
    mechanicPrice: Number,
    finalPrice: Number,
    currency: { type: String, default: 'PKR' },
    // Lowest, fair and highest price in this area when it was asked for. None = any price.
    range: { min: Number, fair: Number, max: Number },
    // How much the night, the demand and the vehicle changed the usual price here (services/suggestedPrice.js).
    factor: Number
  },
  bids: [{
    mechanic: { type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic' },
    price: Number,
    eta: Number, // minutes until they can be there, when the mechanic says so
    counter: Number, // the customer's answer to this price; the mechanic can take it straight away
    // rejected: the customer said no. withdrawn: the mechanic skipped it, went offline or got another job.
    status: { type: String, enum: ['pending', 'accepted', 'rejected', 'withdrawn'], default: 'pending' },
    createdAt: { type: Date, default: Date.now },
    expiresAt: Date // a pending offer counts only until then (utils/offers.js)
  }],
  // Book the first mechanic who agrees to the customer's price, without asking again.
  autoAccept: { type: Boolean, default: false },
  // An open request ends then. Later when the price goes up or the request is changed.
  expiresAt: Date,
  acceptedAt: Date,
  // Booking the same mechanic again: only they see it until then.
  askFirst: { mechanic: { type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic' }, until: Date, opened: Boolean },
  // The customer changed something after booking; the mechanic has to agree again before setting off.
  change: { at: Date, what: [String] },
  // Mechanics who don't want this one.
  skippedBy: { type: [mongoose.Schema.Types.ObjectId], select: false, default: undefined },
  // Mechanics who have had this request on their screen; the customer sees how many.
  seenBy: { type: [mongoose.Schema.Types.ObjectId], select: false, default: undefined },
  scheduleDate: {
    type: Date,
    default: Date.now
  },
  // Booked for later (scheduleDate is then the agreed time), not "now".
  isScheduled: { type: Boolean, default: false },
  // "Share my trip" link (routes/share.js).
  share: {
    token: { type: String, index: true, sparse: true },
    createdAt: Date
  },
  scheduleReminderSent: { type: Boolean, default: false },
  // A common job at a set price (utils/fixedJobs.js): no bargaining, the first mechanic to take it is booked.
  fixedJob: { type: String, enum: ['jump_start', 'tyre_change', 'oil_change', 'checkup', 'fitting'] },
  // Tow requests: where the car goes. Only mechanics with a tow truck see these.
  tow: {
    destination: { coordinates: { type: [Number], default: undefined }, address: String },
    km: Number
  },
  // Fitting parts bought in this order.
  fitOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  // The customer gives this to the mechanic at the car (utils/jobRules.js). Never sent to the mechanic.
  startCode: { type: String, select: false },
  startCodeFails: { type: Number, select: false },
  startCodeLockedUntil: { type: Date, select: false },
  // Costs found during the job. Approved ones are already in pricing.finalPrice.
  extras: [{
    label: { type: String, required: true, maxlength: 100 },
    amount: { type: Number, required: true, min: 0 },
    photo: String,
    // fee: owed from a cancelled job (`from`), collected with this bill.
    kind: { type: String, enum: ['labour', 'part', 'fee'] },
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceRequest' },
    status: { type: String, enum: ['pending', 'approved', 'declined'], default: 'pending' },
    createdAt: { type: Date, default: Date.now },
    answeredAt: Date
  }],
  // Late = the other side was already counting on it.
  cancellation: {
    by: { type: String, enum: ['customer', 'mechanic', 'admin', 'system'] }, at: Date, late: Boolean,
    // What the customer owes the mechanic for coming out. Added to the customer's next bill (utils/wallet.js).
    fee: { amount: Number, kind: { type: String, enum: ['travel', 'visit'] }, status: { type: String, enum: ['due', 'collecting', 'collected', 'waived'] }, job: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceRequest' } },
    // The mechanic cancelled at the car: an admin looks at why.
    review: { type: String, enum: ['open', 'fair', 'unfair'] }
  },
  // The customer refused an extra cost the repair needed, so only the visit was charged.
  visitOnly: { type: Boolean, default: false },
  // The mechanic waited at the car and nobody was there. An admin decides if it was fake.
  fakeReport: { status: { type: String, enum: ['open', 'confirmed', 'dismissed'] }, at: Date, note: { type: String, maxlength: 300 } },
  // How far mechanics are asked, once it's further than usual (utils/jobDispatch.js).
  searchKm: Number,
  searchWidenedAt: Date,
  // Free repair if the same problem comes back before `until`.
  guarantee: {
    until: Date,
    claim: {
      status: { type: String, enum: ['open', 'visiting', 'done', 'with_admin'] },
      details: String,
      askedAt: Date,
      location: { coordinates: { type: [Number], default: undefined }, address: String },
      visit: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceRequest' }
    }
  },
  // This job is that free repair, for the job named here.
  guaranteeOf: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceRequest' },
  leftAt: Date, // when the mechanic set off
  nearAt: Date, // when the customer was told they're almost there
  estimatedArrival: Date,
  actualArrival: Date,
  completionTime: Date,
  duration: Number, // in minutes
  payment: {
    method: { type: String, enum: ['cash', 'card', 'online'], default: 'cash' },
    status: { type: String, enum: ['pending', 'paid', 'refunded'], default: 'pending' },
    transactionId: String,
    amount: Number,
    tip: Number, // on top of amount, and all of it is the mechanic's
    paidAt: Date,
    refundedAt: Date,
    refundReason: String,
    refundAmount: Number
  },
  rating: {
    customerRating: { type: Number, min: 1, max: 5 },
    customerComment: String,
    customerTags: { type: [String], default: undefined },
    mechanicRating: { type: Number, min: 1, max: 5 },
    mechanicComment: String,
    mechanicTags: { type: [String], default: undefined }
  },
  images: [String], // URLs of uploaded images
  // Taken by the mechanic, so both sides can see what was done.
  photos: { before: [String], after: [String] },
  notes: String,
  cancellationReason: String,
  isEmergency: {
    type: Boolean,
    default: false
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  }
}, {
  timestamps: true
});

// Index for location-based queries
serviceRequestSchema.index({ location: '2dsphere' });
serviceRequestSchema.index({ status: 1 });
serviceRequestSchema.index({ customer: 1 });
serviceRequestSchema.index({ mechanic: 1 });
serviceRequestSchema.index({ createdAt: -1 });

// Method to calculate distance between two points
serviceRequestSchema.methods.calculateDistance = function(mechanicLocation) {
  const R = 6371; // Earth's radius in kilometers
  const dLat = (mechanicLocation.coordinates[0] - this.location.coordinates[0]) * Math.PI / 180;
  const dLon = (mechanicLocation.coordinates[1] - this.location.coordinates[1]) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(this.location.coordinates[0] * Math.PI / 180) * Math.cos(mechanicLocation.coordinates[0] * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

module.exports = mongoose.model('ServiceRequest', serviceRequestSchema);
