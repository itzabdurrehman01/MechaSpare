const express = require('express');
const { body, query } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceRequest = require('../models/ServiceRequest');
const SparePart = require('../models/SparePart');
const Order = require('../models/Order');
const cacheService = require('../services/cacheService');
const elasticsearchService = require('../services/elasticsearchService');
const { createBackup, listBackups, BACKUP_KEEP } = require('../utils/backup');
const push = require('../services/pushService');

const router = express.Router();

// All admin routes require admin role
router.use(verifyToken, authorize('admin'));

// @route   GET /api/admin/dashboard/stats
// @desc    Get dashboard statistics
// @access  Private (Admin only)
router.get('/dashboard/stats', asyncHandler(async (req, res) => {
  // Try to get from cache first
  const cacheKey = 'admin:dashboard:stats';
  const cachedStats = await cacheService.get(cacheKey);

  if (cachedStats) {
    return res.json(cachedStats);
  }

  // Calculate stats
  const [
    totalUsers,
    totalMechanics,
    totalServiceRequests,
    totalSpareParts,
    activeUsers,
    verifiedMechanics,
    completedServices,
    lowStockParts
  ] = await Promise.all([
    User.countDocuments(),
    Mechanic.countDocuments(),
    ServiceRequest.countDocuments(),
    SparePart.countDocuments(),
    User.countDocuments({ isActive: true }),
    Mechanic.countDocuments({ verificationStatus: 'approved' }),
    ServiceRequest.countDocuments({ status: 'completed' }),
    SparePart.countDocuments({
      $expr: { $lte: ['$stock', '$minStock'] },
      isActive: true
    })
  ]);

  // Calculate revenue
  const revenueStats = await ServiceRequest.aggregate([
    { $match: { 'payment.status': 'paid' } },
    {
      $group: {
        _id: null,
        totalRevenue: { $sum: '$payment.amount' },
        averageOrderValue: { $avg: '$payment.amount' },
        totalTransactions: { $sum: 1 }
      }
    }
  ]);

  const revenue = revenueStats[0] || { totalRevenue: 0, averageOrderValue: 0, totalTransactions: 0 };

  // Spare-part orders (separate from service payments)
  const [totalOrders, pendingServices, pendingMechanics, orderRevenueStats] = await Promise.all([
    Order.countDocuments(),
    ServiceRequest.countDocuments({ status: { $in: ['pending', 'searching', 'assigned'] } }),
    Mechanic.countDocuments({ verificationStatus: 'pending' }),
    Order.aggregate([
      { $match: { orderStatus: { $ne: 'cancelled' } } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ])
  ]);
  const orderRevenue = orderRevenueStats[0]?.total || 0;

  // Calculate growth metrics
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    newUsersLast30Days,
    newUsersLast7Days,
    newServicesLast30Days,
    newServicesLast7Days
  ] = await Promise.all([
    User.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
    User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
    ServiceRequest.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
    ServiceRequest.countDocuments({ createdAt: { $gte: sevenDaysAgo } })
  ]);

  const stats = {
    overview: {
      totalUsers,
      totalMechanics,
      totalServiceRequests,
      totalSpareParts,
      activeUsers,
      verifiedMechanics,
      completedServices,
      lowStockParts,
      totalOrders,
      pendingServices,
      pendingMechanics
    },
    revenue: {
      totalRevenue: revenue.totalRevenue + orderRevenue,
      serviceRevenue: revenue.totalRevenue,
      orderRevenue,
      averageOrderValue: revenue.averageOrderValue,
      totalTransactions: revenue.totalTransactions
    },
    growth: {
      newUsersLast30Days,
      newUsersLast7Days,
      newServicesLast30Days,
      newServicesLast7Days,
      userGrowthRate: totalUsers > 0 ? ((newUsersLast30Days / totalUsers) * 100).toFixed(2) : 0,
      serviceGrowthRate: totalServiceRequests > 0 ? ((newServicesLast30Days / totalServiceRequests) * 100).toFixed(2) : 0
    }
  };

  // Cache for 5 minutes
  await cacheService.set(cacheKey, stats, 300);

  res.json(stats);
}));

// @route   GET /api/admin/users
// @desc    Get all users with pagination and filtering
// @access  Private (Admin only)
router.get('/users', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('role').optional().isIn(['customer', 'mechanic', 'admin']),
  query('status').optional().isIn(['active', 'inactive']),
  query('search').optional().trim().isLength({ min: 1, max: 100 })
], validate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, role, status, search } = req.query;

  const query = {};
  if (role) query.role = role;
  if (status) query.isActive = status === 'active';

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } }
    ];
  }

  const users = await User.find(query)
    .select('-password -twoFactorSecret')
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await User.countDocuments(query);

  res.json({
    users,
    pagination: {
      current: parseInt(page),
      pages: Math.ceil(total / limit),
      total,
      limit: parseInt(limit)
    }
  });
}));

// @route   GET /api/admin/mechanics
// @desc    Get all mechanics with pagination and filtering
// @access  Private (Admin only)
router.get('/mechanics', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['pending', 'approved', 'rejected']),
  query('search').optional().trim().isLength({ min: 1, max: 100 })
], validate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, status, search } = req.query;

  const query = {};
  if (status) query.verificationStatus = status;

  if (search) {
    query.$or = [
      { 'user.name': { $regex: search, $options: 'i' } },
      { 'user.email': { $regex: search, $options: 'i' } },
      { licenseNumber: { $regex: search, $options: 'i' } }
    ];
  }

  const mechanics = await Mechanic.find(query)
    .populate('user', 'name email phone avatar')
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await Mechanic.countDocuments(query);

  res.json({
    mechanics,
    pagination: {
      current: parseInt(page),
      pages: Math.ceil(total / limit),
      total,
      limit: parseInt(limit)
    }
  });
}));

// @route   PUT /api/admin/mechanics/:id/verify
// @desc    Verify or reject mechanic
// @access  Private (Admin only)
router.put('/mechanics/:id/verify', [
  body('status').isIn(['approved', 'rejected']),
  body('reason').optional().trim().isLength({ max: 500 })
], validate, asyncHandler(async (req, res) => {
  const { status, reason } = req.body;

  const mechanic = await Mechanic.findByIdAndUpdate(
    req.params.id,
    {
      verificationStatus: status,
      rejectionReason: status === 'rejected' ? reason : undefined,
      isVerified: status === 'approved'
    },
    { new: true }
  ).populate('user', 'name email phone');

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic not found' });
  }

  // Update Elasticsearch index
  await elasticsearchService.indexMechanic(mechanic);

  // Clear cache
  await cacheService.del('admin:dashboard:stats');

  res.json({
    message: `Mechanic ${status} successfully`,
    mechanic
  });
}));

// @route   GET /api/admin/service-requests
// @desc    Get all service requests with pagination and filtering
// @access  Private (Admin only)
router.get('/service-requests', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['pending', 'searching', 'assigned', 'accepted', 'on_the_way', 'arrived', 'in_progress', 'completed', 'cancelled']),
  query('serviceType').optional().isIn(['emergency', 'maintenance', 'repair', 'diagnostic']),
  query('search').optional().trim().isLength({ min: 1, max: 100 })
], validate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, status, serviceType, search } = req.query;

  const query = {};
  if (status) query.status = status;
  if (serviceType) query.serviceType = serviceType;

  if (search) {
    query.$or = [
      { issue: { $regex: search, $options: 'i' } },
      { 'vehicle.make': { $regex: search, $options: 'i' } },
      { 'vehicle.model': { $regex: search, $options: 'i' } }
    ];
  }

  const serviceRequests = await ServiceRequest.find(query)
    .populate('customer', 'name email phone')
    .populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name email phone' } })
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await ServiceRequest.countDocuments(query);

  res.json({
    serviceRequests,
    pagination: {
      current: parseInt(page),
      pages: Math.ceil(total / limit),
      total,
      limit: parseInt(limit)
    }
  });
}));

// @route   GET /api/admin/orders
// @desc    All spare-part orders, newest first
// @access  Private (Admin only)
router.get('/orders', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['pending', 'processing', 'shipped', 'delivered', 'cancelled'])
], validate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, status } = req.query;
  const filter = status ? { orderStatus: status } : {};

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit),
    Order.countDocuments(filter)
  ]);

  res.json({
    orders,
    pagination: { current: parseInt(page), pages: Math.ceil(total / limit), total, limit: parseInt(limit) }
  });
}));

// @route   PUT /api/admin/orders/:id/status
// @desc    Move an order along; cancelling returns its stock
// @access  Private (Admin only)
router.put('/orders/:id/status', [
  body('status').isIn(['pending', 'processing', 'shipped', 'delivered', 'cancelled'])
], validate, asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    return res.status(404).json({ message: 'Order not found' });
  }
  if (['delivered', 'cancelled'].includes(order.orderStatus)) {
    return res.status(400).json({ message: `Order is already ${order.orderStatus}` });
  }

  const { status } = req.body;
  if (status === 'cancelled') {
    await Promise.all(order.items.map((i) => SparePart.updateOne({ _id: i.part }, { $inc: { stock: i.quantity } })));
  }
  order.orderStatus = status;
  if (status === 'delivered' && order.paymentStatus === 'pending') {
    order.paymentStatus = 'paid'; // cash on delivery collected
  }
  await order.save();
  await cacheService.del('admin:dashboard:stats');

  const ref = `#${String(order._id).slice(-6).toUpperCase()}`;
  const orderNote = {
    processing: { title: `Order ${ref} is being packed`, body: 'We’re getting your parts ready to ship.' },
    shipped: { title: `Order ${ref} is on its way`, body: 'Your parts have shipped. Pay cash when they arrive.' },
    delivered: { title: `Order ${ref} delivered`, body: 'Your parts have arrived. Thanks for shopping with MechaSpare.' },
    cancelled: { title: `Order ${ref} cancelled`, body: 'Your order was cancelled. Contact support if this is unexpected.' }
  }[status];
  if (orderNote) push.toUser(order.user, { ...orderNote, url: '/history?tab=orders', tag: `order-${order._id}` });

  res.json({ message: `Order marked ${status}`, order });
}));

// @route   GET /api/admin/spare-parts
// @desc    Get all spare parts with pagination and filtering
// @access  Private (Admin only)
router.get('/spare-parts', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('category').optional().isIn(['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'Tyres', 'Body', 'Interior', 'Exterior']),
  query('status').optional().isIn(['active', 'inactive', 'low-stock']),
  query('search').optional().trim().isLength({ min: 1, max: 100 })
], validate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, category, status, search } = req.query;

  const query = {};
  if (category) query.category = category;
  if (status === 'active') query.isActive = true;
  if (status === 'inactive') query.isActive = false;
  if (status === 'low-stock') {
    query.$expr = { $lte: ['$stock', '$minStock'] };
    query.isActive = true;
  }

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { partNumber: { $regex: search, $options: 'i' } },
      { brand: { $regex: search, $options: 'i' } },
      { company: { $regex: search, $options: 'i' } }
    ];
  }

  const spareParts = await SparePart.find(query)
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await SparePart.countDocuments(query);

  res.json({
    spareParts,
    pagination: {
      current: parseInt(page),
      pages: Math.ceil(total / limit),
      total,
      limit: parseInt(limit)
    }
  });
}));

// @route   GET /api/admin/analytics/revenue
// @desc    Get revenue analytics
// @access  Private (Admin only)
router.get('/analytics/revenue', [
  query('period').optional().isIn(['7d', '30d', '90d', '1y']),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601()
], validate, asyncHandler(async (req, res) => {
  const { period = '30d', startDate, endDate } = req.query;

  let dateFilter = {};
  if (startDate && endDate) {
    dateFilter['payment.paidAt'] = {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    };
  } else {
    const days = period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : 365;
    const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    dateFilter['payment.paidAt'] = { $gte: start };
  }

  // Revenue by day
  const revenueByDay = await ServiceRequest.aggregate([
    { $match: { 'payment.status': 'paid', ...dateFilter } },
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

  // Revenue by service type
  const revenueByServiceType = await ServiceRequest.aggregate([
    { $match: { 'payment.status': 'paid', ...dateFilter } },
    {
      $group: {
        _id: '$serviceType',
        revenue: { $sum: '$payment.amount' },
        count: { $sum: 1 }
      }
    }
  ]);

  // Payment method distribution
  const paymentMethods = await ServiceRequest.aggregate([
    { $match: { 'payment.status': 'paid', ...dateFilter } },
    {
      $group: {
        _id: '$payment.method',
        revenue: { $sum: '$payment.amount' },
        count: { $sum: 1 }
      }
    }
  ]);

  res.json({
    revenueByDay,
    revenueByServiceType,
    paymentMethods
  });
}));

// @route   GET /api/admin/analytics/users
// @desc    Get user analytics
// @access  Private (Admin only)
router.get('/analytics/users', [
  query('period').optional().isIn(['7d', '30d', '90d', '1y'])
], validate, asyncHandler(async (req, res) => {
  const { period = '30d' } = req.query;
  const days = period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : 365;
  const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  // User registrations by day
  const registrationsByDay = await User.aggregate([
    { $match: { createdAt: { $gte: start } } },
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

  // Users by role
  const usersByRole = await User.aggregate([
    {
      $group: {
        _id: '$role',
        count: { $sum: 1 }
      }
    }
  ]);

  // User activity
  const activeUsers = await User.countDocuments({
    isActive: true,
    updatedAt: { $gte: start }
  });

  res.json({
    registrationsByDay,
    usersByRole,
    activeUsers
  });
}));

// @route   GET /api/admin/system/health
// @desc    Get system health status
// @access  Private (Admin only)
router.get('/system/health', asyncHandler(async (req, res) => {
  const [
    elasticsearchHealth,
    cacheStats,
    dbStats
  ] = await Promise.all([
    elasticsearchService.healthCheck(),
    cacheService.getStats(),
    // MongoDB stats would go here
    Promise.resolve({ status: 'green' })
  ]);

  res.json({
    elasticsearch: elasticsearchHealth,
    cache: cacheStats,
    database: dbStats,
    timestamp: new Date()
  });
}));

// @route   POST /api/admin/system/cache/clear
// @desc    Clear all cache
// @access  Private (Admin only)
router.post('/system/cache/clear', asyncHandler(async (req, res) => {
  await cacheService.flushAll();
  res.json({ message: 'Cache cleared successfully' });
}));

// @route   GET /api/admin/backups
// @desc    Database backups on the server, newest first
router.get('/backups', asyncHandler(async (req, res) => {
  const backups = listBackups().map(({ dir, ...b }) => b);
  res.json({
    backups,
    keep: BACKUP_KEEP,
    enabled: process.env.BACKUP_ENABLED !== 'false',
    schedule: process.env.BACKUP_CRON || '0 3 * * *'
  });
}));

// @route   POST /api/admin/backups
// @desc    Back up the database now
router.post('/backups', asyncHandler(async (req, res) => {
  const b = await createBackup({ reason: 'manual' });
  res.status(201).json({
    message: 'Backup written',
    backup: { name: b.name, collections: b.collections, bytes: b.bytes }
  });
}));

module.exports = router;
