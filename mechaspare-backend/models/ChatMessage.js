// One message between the customer and the mechanic of a job. Kept for 90 days.
const mongoose = require('mongoose');

const KEEP_DAYS = 90;

const chatMessageSchema = new mongoose.Schema({
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceRequest', required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderType: String,
  message: { type: String, maxlength: 2000 },
  voice: { url: String, duration: Number },
  createdAt: { type: Date, default: Date.now }
});

chatMessageSchema.index({ service: 1, createdAt: 1 });
chatMessageSchema.index({ createdAt: 1 }, { expireAfterSeconds: KEEP_DAYS * 24 * 3600 });

// As the chat window reads it.
chatMessageSchema.methods.forChat = function forChat() {
  return {
    _id: String(this._id),
    serviceId: String(this.service),
    senderId: String(this.sender),
    senderType: this.senderType,
    message: this.message || '',
    ...(this.voice?.url ? { voice: { url: this.voice.url, duration: this.voice.duration } } : {}),
    timestamp: this.createdAt
  };
};

module.exports = mongoose.model('ChatMessage', chatMessageSchema);
