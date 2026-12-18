const mongoose = require('mongoose');

const ticketSchema = new mongoose.Schema({
  // Generated in pre('validate') below.
  ticketNumber: {
    type: String,
    unique: true
  },
  // Signed-in sender; guests leave name + email in `contact` instead.
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  contact: {
    name: { type: String, trim: true, maxlength: 100 },
    email: { type: String, trim: true, lowercase: true, maxlength: 200 }
  },
  category: {
    type: String,
    enum: ['technical', 'billing', 'service', 'general', 'complaint', 'suggestion'],
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  status: {
    type: String,
    enum: ['open', 'in_progress', 'pending_customer', 'pending_support', 'resolved', 'closed'],
    default: 'open'
  },
  subject: {
    type: String,
    required: [true, 'Subject is required'],
    trim: true,
    maxlength: [200, 'Subject cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    trim: true,
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  assignedAt: Date,
  resolvedAt: Date,
  closedAt: Date,
  resolution: String,
  satisfaction: {
    rating: { type: Number, min: 1, max: 5 },
    feedback: String,
    ratedAt: Date
  },
  attachments: [{
    filename: String,
    url: String,
    uploadedAt: { type: Date, default: Date.now() }
  }],
  tags: [String],
  relatedService: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ServiceRequest'
  },
  relatedOrder: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order'
  },
  messages: [{
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    message: {
      type: String,
      required: true,
      maxlength: [1000, 'Message cannot exceed 1000 characters']
    },
    isInternal: {
      type: Boolean,
      default: false
    },
    attachments: [{
      filename: String,
      url: String
    }],
    createdAt: { type: Date, default: Date.now() }
  }],
  escalation: {
    escalatedAt: Date,
    escalatedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reason: String
  },
  sla: {
    responseTime: Number, // in hours
    resolutionTime: Number, // in hours
    firstResponseAt: Date,
    lastResponseAt: Date
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
ticketSchema.index({ ticketNumber: 1 });
ticketSchema.index({ user: 1 });
ticketSchema.index({ status: 1 });
ticketSchema.index({ priority: 1 });
ticketSchema.index({ category: 1 });
ticketSchema.index({ assignedTo: 1 });
ticketSchema.index({ createdAt: -1 });

// Pre-save middleware to generate ticket number
// Runs before validation so the number exists when the document is checked.
ticketSchema.pre('validate', async function(next) {
  if (this.isNew && !this.ticketNumber) {
    const stamp = Date.now().toString(36).toUpperCase();
    const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
    this.ticketNumber = `TKT-${stamp}${rand}`;
  }
  next();
});

// Method to add message
ticketSchema.methods.addMessage = function(senderId, message, isInternal = false, attachments = []) {
  this.messages.push({
    sender: senderId,
    message,
    isInternal,
    attachments,
    createdAt: new Date()
  });
  
  this.sla.lastResponseAt = new Date();
  
  if (!this.sla.firstResponseAt) {
    this.sla.firstResponseAt = new Date();
  }
};

// Method to assign ticket
ticketSchema.methods.assignTo = function(userId) {
  this.assignedTo = userId;
  this.assignedAt = new Date();
  this.status = 'in_progress';
};

// Method to resolve ticket
ticketSchema.methods.resolve = function(resolution) {
  this.status = 'resolved';
  this.resolution = resolution;
  this.resolvedAt = new Date();
};

// Method to close ticket
ticketSchema.methods.close = function() {
  this.status = 'closed';
  this.closedAt = new Date();
};

// Method to escalate ticket
ticketSchema.methods.escalate = function(userId, reason) {
  this.escalation = {
    escalatedAt: new Date(),
    escalatedTo: userId,
    reason
  };
  this.priority = 'urgent';
};

// Method to rate satisfaction
ticketSchema.methods.rateSatisfaction = function(rating, feedback) {
  this.satisfaction = {
    rating,
    feedback,
    ratedAt: new Date()
  };
};

// Static method to get ticket statistics
ticketSchema.statics.getStatistics = async function(filters = {}) {
  const matchStage = {};
  
  if (filters.dateFrom && filters.dateTo) {
    matchStage.createdAt = {
      $gte: new Date(filters.dateFrom),
      $lte: new Date(filters.dateTo)
    };
  }
  
  if (filters.category) {
    matchStage.category = filters.category;
  }
  
  if (filters.status) {
    matchStage.status = filters.status;
  }

  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalTickets: { $sum: 1 },
        openTickets: {
          $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] }
        },
        inProgressTickets: {
          $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] }
        },
        resolvedTickets: {
          $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] }
        },
        closedTickets: {
          $sum: { $cond: [{ $eq: ['$status', 'closed'] }, 1, 0] }
        },
        urgentTickets: {
          $sum: { $cond: [{ $eq: ['$priority', 'urgent'] }, 1, 0] }
        },
        averageResolutionTime: {
          $avg: {
            $cond: [
              { $ne: ['$resolvedAt', null] },
              {
                $divide: [
                  { $subtract: ['$resolvedAt', '$createdAt'] },
                  1000 * 60 * 60 // Convert to hours
                ]
              },
              null
            ]
          }
        },
        averageSatisfaction: {
          $avg: {
            $cond: [
              { $ne: ['$satisfaction.rating', null] },
              '$satisfaction.rating',
              null
            ]
          }
        }
      }
    }
  ]);

  return stats[0] || {
    totalTickets: 0,
    openTickets: 0,
    inProgressTickets: 0,
    resolvedTickets: 0,
    closedTickets: 0,
    urgentTickets: 0,
    averageResolutionTime: 0,
    averageSatisfaction: 0
  };
};

module.exports = mongoose.model('Ticket', ticketSchema);

