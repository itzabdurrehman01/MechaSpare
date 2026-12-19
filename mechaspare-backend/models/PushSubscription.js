// models/PushSubscription.js
// One row per device that asked for notifications.
//   web  - a browser (Web Push: endpoint + keys)
//   fcm  - the Android app (Firebase Cloud Messaging token)
//   apns - the iPhone app (Apple Push Notification service device token)

const mongoose = require('mongoose');

const pushSubscriptionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  kind: { type: String, enum: ['web', 'fcm', 'apns'], required: true },
  // Unique per device: the Web Push endpoint, or the FCM / APNs token.
  key: { type: String, required: true, unique: true },
  keys: {
    p256dh: String,
    auth: String
  },
  userAgent: { type: String, maxlength: 300 },
  lastSuccessAt: Date,
  failures: { type: Number, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model('PushSubscription', pushSubscriptionSchema);
