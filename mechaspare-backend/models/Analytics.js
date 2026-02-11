const mongoose = require('mongoose');

const analyticsSchema = new mongoose.Schema({
  eventType: {
    type: String,
    required: true,
    enum: ['page_view', 'user_action', 'service_request', 'payment', 'search', 'error']
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  sessionId: String,
  eventData: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  },
  metadata: {
    userAgent: String,
    ipAddress: String,
    deviceType: String,
    platform: String,
    version: String,
    location: {
      country: String,
      city: String,
      coordinates: [Number]
    }
  },
  timestamp: {
    type: Date,
    default: Date.now()
  }
}, {
  timestamps: true
});

const reportSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  description: String,
  type: {
    type: String,
    enum: ['dashboard', 'custom', 'scheduled'],
    default: 'custom'
  },
  category: {
    type: String,
    enum: ['revenue', 'users', 'services', 'inventory', 'performance', 'marketing'],
    required: true
  },
  filters: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  },
  metrics: [{
    name: String,
    type: {
      type: String,
      enum: ['count', 'sum', 'average', 'percentage', 'trend']
    },
    field: String,
    aggregation: String
  }],
  dimensions: [{
    name: String,
    field: String,
    groupBy: String
  }],
  chartType: {
    type: String,
    enum: ['line', 'bar', 'pie', 'table', 'metric'],
    default: 'table'
  },
  schedule: {
    frequency: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'quarterly'],
      default: 'monthly'
    },
    time: String,
    recipients: [String],
    isActive: { type: Boolean, default: false }
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isPublic: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

const reportExecutionSchema = new mongoose.Schema({
  report: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Report',
    required: true
  },
  executedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  executionType: {
    type: String,
    enum: ['manual', 'scheduled'],
    default: 'manual'
  },
  status: {
    type: String,
    enum: ['running', 'completed', 'failed'],
    default: 'running'
  },
  startTime: {
    type: Date,
    default: Date.now()
  },
  endTime: Date,
  duration: Number, // in milliseconds
  data: mongoose.Schema.Types.Mixed,
  error: String,
  parameters: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true
});

// Indexes
analyticsSchema.index({ eventType: 1, timestamp: -1 });
analyticsSchema.index({ userId: 1, timestamp: -1 });
analyticsSchema.index({ sessionId: 1 });
analyticsSchema.index({ timestamp: -1 });

reportSchema.index({ category: 1 });
reportSchema.index({ createdBy: 1 });
reportSchema.index({ isPublic: 1 });
reportSchema.index({ isActive: 1 });

reportExecutionSchema.index({ report: 1, startTime: -1 });
reportExecutionSchema.index({ status: 1 });
reportExecutionSchema.index({ executedBy: 1 });

// Analytics methods
analyticsSchema.statics.trackEvent = function(eventType, eventData, userId = null, metadata = {}) {
  return this.create({
    eventType,
    userId,
    eventData,
    metadata,
    timestamp: new Date()
  });
};

analyticsSchema.statics.getEventMetrics = async function(filters = {}) {
  const matchStage = {};
  
  if (filters.eventType) {
    matchStage.eventType = filters.eventType;
  }
  
  if (filters.userId) {
    matchStage.userId = filters.userId;
  }
  
  if (filters.dateFrom && filters.dateTo) {
    matchStage.timestamp = {
      $gte: new Date(filters.dateFrom),
      $lte: new Date(filters.dateTo)
    };
  }

  const metrics = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$eventType',
        count: { $sum: 1 },
        uniqueUsers: { $addToSet: '$userId' }
      }
    },
    {
      $project: {
        eventType: '$_id',
        count: 1,
        uniqueUsers: { $size: '$uniqueUsers' }
      }
    }
  ]);

  return metrics;
};

analyticsSchema.statics.getUserJourney = async function(userId, limit = 50) {
  return this.find({ userId })
    .sort({ timestamp: -1 })
    .limit(limit)
    .select('eventType eventData timestamp')
    .lean();
};

analyticsSchema.statics.getConversionFunnel = async function(filters = {}) {
  const matchStage = {};
  
  if (filters.dateFrom && filters.dateTo) {
    matchStage.timestamp = {
      $gte: new Date(filters.dateFrom),
      $lte: new Date(filters.dateTo)
    };
  }

  const funnel = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$eventType',
        count: { $sum: 1 },
        uniqueUsers: { $addToSet: '$userId' }
      }
    },
    {
      $project: {
        eventType: '$_id',
        count: 1,
        uniqueUsers: { $size: '$uniqueUsers' }
      }
    },
    { $sort: { count: -1 } }
  ]);

  return funnel;
};

// Report methods
reportSchema.methods.execute = async function(parameters = {}) {
  const execution = new ReportExecution({
    report: this._id,
    executionType: 'manual',
    parameters: parameters
  });
  
  await execution.save();
  
  try {
    execution.status = 'running';
    await execution.save();
    
    // Execute the report based on type and metrics
    const data = await this.generateReportData(parameters);
    
    execution.status = 'completed';
    execution.endTime = new Date();
    execution.duration = execution.endTime - execution.startTime;
    execution.data = data;
    await execution.save();
    
    return { success: true, data, executionId: execution._id };
  } catch (error) {
    execution.status = 'failed';
    execution.endTime = new Date();
    execution.duration = execution.endTime - execution.startTime;
    execution.error = error.message;
    await execution.save();
    
    return { success: false, error: error.message };
  }
};

reportSchema.methods.generateReportData = async function(parameters = {}) {
  const data = {};
  
  for (const metric of this.metrics) {
    switch (metric.type) {
      case 'count':
        data[metric.name] = await this.getCountMetric(metric, parameters);
        break;
      case 'sum':
        data[metric.name] = await this.getSumMetric(metric, parameters);
        break;
      case 'average':
        data[metric.name] = await this.getAverageMetric(metric, parameters);
        break;
      case 'percentage':
        data[metric.name] = await this.getPercentageMetric(metric, parameters);
        break;
      case 'trend':
        data[metric.name] = await this.getTrendMetric(metric, parameters);
        break;
    }
  }
  
  return data;
};

reportSchema.methods.getCountMetric = async function(metric, parameters) {
  const model = this.getModelForCategory();
  const query = this.buildQuery(parameters);
  
  return await model.countDocuments(query);
};

reportSchema.methods.getSumMetric = async function(metric, parameters) {
  const model = this.getModelForCategory();
  const query = this.buildQuery(parameters);
  
  const result = await model.aggregate([
    { $match: query },
    { $group: { _id: null, sum: { $sum: `$${metric.field}` } } }
  ]);
  
  return result[0]?.sum || 0;
};

reportSchema.methods.getAverageMetric = async function(metric, parameters) {
  const model = this.getModelForCategory();
  const query = this.buildQuery(parameters);
  
  const result = await model.aggregate([
    { $match: query },
    { $group: { _id: null, average: { $avg: `$${metric.field}` } } }
  ]);
  
  return result[0]?.average || 0;
};

reportSchema.methods.getPercentageMetric = async function(metric, parameters) {
  const total = await this.getCountMetric({ field: metric.field }, parameters);
  const subset = await this.getCountMetric({ field: metric.field, ...metric.filters }, parameters);
  
  return total > 0 ? (subset / total) * 100 : 0;
};

reportSchema.methods.getTrendMetric = async function(metric, parameters) {
  const model = this.getModelForCategory();
  const query = this.buildQuery(parameters);
  
  const result = await model.aggregate([
    { $match: query },
    {
      $group: {
        _id: {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' },
          day: { $dayOfMonth: '$createdAt' }
        },
        count: { $sum: 1 }
      }
    },
    { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
  ]);
  
  return result;
};

reportSchema.methods.getModelForCategory = function() {
  const models = {
    revenue: require('./ServiceRequest'),
    users: require('./User'),
    services: require('./ServiceRequest'),
    inventory: require('./SparePart'),
    performance: require('./Analytics'),
    marketing: require('./Analytics')
  };
  
  return models[this.category];
};

reportSchema.methods.buildQuery = function(parameters) {
  const query = {};
  
  if (parameters.dateFrom && parameters.dateTo) {
    query.createdAt = {
      $gte: new Date(parameters.dateFrom),
      $lte: new Date(parameters.dateTo)
    };
  }
  
  // Add other filters from report configuration
  for (const [key, value] of Object.entries(this.filters)) {
    if (parameters[key] !== undefined) {
      query[key] = value;
    }
  }
  
  return query;
};

// Static method to get dashboard metrics
reportSchema.statics.getDashboardMetrics = async function() {
  const [
    totalUsers,
    totalMechanics,
    totalServices,
    totalRevenue,
    activeUsers,
    completedServices
  ] = await Promise.all([
    require('./User').countDocuments(),
    require('./Mechanic').countDocuments(),
    require('./ServiceRequest').countDocuments(),
    require('./ServiceRequest').aggregate([
      { $match: { 'payment.status': 'paid' } },
      { $group: { _id: null, total: { $sum: '$payment.amount' } } }
    ]),
    require('./User').countDocuments({ isActive: true }),
    require('./ServiceRequest').countDocuments({ status: 'completed' })
  ]);

  return {
    totalUsers,
    totalMechanics,
    totalServices,
    totalRevenue: totalRevenue[0]?.total || 0,
    activeUsers,
    completedServices,
    completionRate: totalServices > 0 ? (completedServices / totalServices) * 100 : 0
  };
};

// Static method to get revenue analytics
reportSchema.statics.getRevenueAnalytics = async function(period = '30d') {
  const days = period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : 365;
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const revenueByDay = await require('./ServiceRequest').aggregate([
    {
      $match: {
        'payment.status': 'paid',
        'payment.paidAt': { $gte: startDate }
      }
    },
    {
      $group: {
        _id: {
          year: { $year: '$payment.paidAt' },
          month: { $month: '$payment.paidAt' },
          day: { $dayOfMonth: '$payment.paidAt' }
        },
        revenue: { $sum: '$payment.amount' },
        count: { $sum: 1 }
      }
    },
    { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
  ]);

  const revenueByServiceType = await require('./ServiceRequest').aggregate([
    {
      $match: {
        'payment.status': 'paid',
        'payment.paidAt': { $gte: startDate }
      }
    },
    {
      $group: {
        _id: '$serviceType',
        revenue: { $sum: '$payment.amount' },
        count: { $sum: 1 }
      }
    }
  ]);

  return {
    revenueByDay,
    revenueByServiceType
  };
};

module.exports = {
  Analytics: mongoose.model('Analytics', analyticsSchema),
  Report: mongoose.model('Report', reportSchema),
  ReportExecution: mongoose.model('ReportExecution', reportExecutionSchema)
};

