const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceRequest = require('../models/ServiceRequest');
const SparePart = require('../models/SparePart');
const Order = require('../models/Order');
const cacheService = require('../services/cacheService');
const elasticsearchService = require('../services/elasticsearchService');
const rateLimit = require('express-rate-limit');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { createBackup, listBackups, offsiteEnabled, BACKUP_KEEP } = require('../utils/backup');
const { backupTar } = require('../utils/backupTar');
const Settings = require('../models/Settings');
const storage = require('../services/storage');
const { stockAdded } = require('../utils/stockAlerts');
const downloadLimiter = rateLimit({ windowMs: 60 * 60_000, max: 10, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many downloads. Please try again later.' } });
const push = require('../services/pushService');
const { say, languageOf } = require('../utils/messages');
const mailer = require('../services/mailer');
const { balanceFor } = require('../utils/payouts');
const { setRole } = require('../utils/mechanicRole');
const { ACTIVE_STATUSES, hasActiveJob } = require('../utils/jobDispatch');

const hasOpenRequest = (customer) => ServiceRequest.exists({ customer, status: { $in: ['pending', 'searching', ...ACTIVE_STATUSES] } });

const router = express.Router();

// All admin routes require admin role
router.use(verifyToken, authorize('admin'));
router.use('/export', require('./adminExport'));

// @route   DELETE /api/admin/mechanics/:id/portfolio/:photoId
// @desc    Take a photo off a mechanic's public profile
router.delete('/mechanics/:id([0-9a-fA-F]{24})/portfolio/:photoId([0-9a-fA-F]{24})', asyncHandler(async (req, res) => {
  const before = await Mechanic.findOneAndUpdate({ _id: req.params.id }, { $pull: { portfolio: { _id: req.params.photoId } } }, { returnDocument: 'before' });
  const photo = before?.portfolio.id(req.params.photoId);
  if (!photo) return res.status(404).json({ message: 'Photo not found' });
  await storage.removeUrl(photo.url);
  return res.json({ message: 'Photo removed' });
}));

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
    .select('+cnicNumber')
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

// @route   GET /api/admin/mechanics/unfinished
// @desc    People who started applying but haven't sent it, newest first, with what's missing.
//          Their CNIC and licence numbers stay private until they send the application.
router.get('/mechanics/unfinished', asyncHandler(async (req, res) => {
  const { REQUIRED } = require('./mechanicDocs');
  const contact = 'name email phone createdAt';
  const drafts = await Mechanic.find({ verificationStatus: 'draft' })
    .select('+cnicNumber licenseNumber workSummary idDocuments createdAt').populate('user', contact).sort({ createdAt: -1 }).limit(100).lean();
  const signedUp = await User.find({ role: 'customer', wantsToBeMechanic: true, _id: { $nin: await Mechanic.distinct('user') } })
    .select(contact).sort({ createdAt: -1 }).limit(100).lean();

  const row = (user, m) => ({
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    startedAt: m?.createdAt || user.createdAt,
    missing: [
      ...(!m?.cnicNumber || !m.workSummary || /^PENDING-/.test(m.licenseNumber || 'PENDING-') ? ['details'] : []),
      ...REQUIRED.filter((t) => !(m?.idDocuments || []).some((d) => d.type === t && d.status !== 'rejected'))
    ]
  });
  const applications = [...drafts.filter((m) => m.user).map((m) => row(m.user, m)), ...signedUp.map((u) => row(u))]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 100);
  res.json({ applications });
}));

// @route   PUT /api/admin/mechanics/:id/verify
// @desc    Verify or reject mechanic
// @access  Private (Admin only)
router.put('/mechanics/:id/verify', [
  body('status').isIn(['approved', 'rejected']),
  body('reason').optional().trim().isLength({ max: 500 })
], validate, asyncHandler(async (req, res) => {
  const { status, reason } = req.body;

  // Approval needs the ID documents checked (off with REQUIRE_MECHANIC_DOCS=false, and in tests).
  const docsRequired = process.env.REQUIRE_MECHANIC_DOCS ? process.env.REQUIRE_MECHANIC_DOCS !== 'false' : process.env.NODE_ENV !== 'test';
  if (status === 'approved' && docsRequired) {
    const { REQUIRED } = require('./mechanicDocs');
    const current = await Mechanic.findById(req.params.id).select('idDocuments').lean();
    const missing = REQUIRED.filter((t) => !(current?.idDocuments || []).some((d) => d.type === t && d.status === 'approved'));
    if (missing.length) {
      return res.status(400).json({ message: `Approve these documents first: ${missing.map((t) => t.replace(/_/g, ' ')).join(', ')}` });
    }
    const face = (await Mechanic.findById(req.params.id).select('verificationStatus +selfies').lean());
    // People who applied before selfies existed are asked for one after they're approved.
    if (face?.selfies?.length && face.selfies.at(-1).status !== 'approved') return res.status(400).json({ message: 'Compare their selfie with the CNIC and approve it first.' });
  }

  const application = await Mechanic.findById(req.params.id).select('user verificationStatus').lean();
  if (!application) return res.status(404).json({ message: 'Mechanic not found' });
  if (application.verificationStatus === 'draft') return res.status(400).json({ message: 'They haven’t sent this application yet.' });
  // Changing the account type mid-job would lock them out of that job.
  if (status === 'approved' && application.verificationStatus !== 'approved' && await hasOpenRequest(application.user)) {
    return res.status(409).json({ message: 'This person is getting help as a customer right now. Approve them once that job is finished or cancelled.' });
  }
  if (status === 'rejected' && application.verificationStatus === 'approved') {
    if (await hasActiveJob(application._id)) return res.status(409).json({ message: 'This mechanic is on a job right now. Wait until it’s finished.' });
    const { available, requested } = await balanceFor(application._id);
    if (available + requested > 0) return res.status(409).json({ message: `Pay this mechanic the PKR ${(available + requested).toLocaleString('en-US')} they’re owed first.` });
  }

  const mechanic = await Mechanic.findByIdAndUpdate(
    req.params.id,
    {
      verificationStatus: status,
      rejectionReason: status === 'rejected' ? reason : undefined,
      isVerified: status === 'approved'
    },
    { returnDocument: 'after' }
  ).populate('user', 'name email phone preferences.language');

  if (!mechanic) {
    return res.status(404).json({ message: 'Mechanic not found' });
  }

  // The approval is what turns a customer account into a mechanic account.
  await setRole(application.user, status === 'approved' ? 'mechanic' : 'customer');

  if (status !== application.verificationStatus && mechanic.user) {
    const approved = status === 'approved';
    const removed = application.verificationStatus === 'approved';
    // Not awaited: a slow email service shouldn't hold up the admin.
    mailer.sendQuietly({
      to: mechanic.user.email,
      ...mailer.letter(languageOf(mechanic.user), {
        subject: approved ? say('You’re approved as a MechaSpare mechanic') : removed ? say('Your MechaSpare mechanic account has been stopped') : say('Your mechanic application needs changes'),
        heading: approved ? say('You’re approved') : removed ? say('Your mechanic account has been stopped') : say('Your application needs changes'),
        greeting: mechanic.user.name,
        lines: approved
          ? [say('Our team has checked your details. Your account is now a mechanic account: go online and requests near you will arrive.')]
          : [[removed ? say('You can’t take jobs any more. Your account is now a customer account.') : say('Our team couldn’t approve your application yet.'), reason && say('The reason: {reason}', { reason })], say('You can correct it and send it again.')],
        button: approved ? { label: say('Open the mechanic portal'), path: '/mechanic/dashboard' } : { label: say('Fix my application'), path: '/become-a-mechanic' }
      })
    });
  }

  require('../services/pushService').toUser(mechanic.user?._id, status === 'approved'
    ? { title: say('You’re approved'), body: say('Go online to start getting requests near you.'), url: '/mechanic/dashboard', tag: 'verification' }
    : { title: application.verificationStatus === 'approved' ? say('Your mechanic account has been stopped') : say('Your application needs changes'), body: reason || say('Check your documents and try again.'), url: '/become-a-mechanic', tag: 'verification' });

  // Update Elasticsearch index
  await elasticsearchService.indexMechanic(mechanic);

  // Clear cache
  await cacheService.del('admin:dashboard:stats');

  res.json({
    message: `Mechanic ${status} successfully`,
    mechanic
  });
}));

// @route   GET /api/admin/live
// @desc    Every open request and job, and the mechanics who are online, for the live map
router.get('/live', asyncHandler(async (req, res) => {
  const { stillOpen } = require('../utils/jobDispatch');
  const [open, active, online] = await Promise.all([
    ServiceRequest.find({ status: 'pending', ...stillOpen() }).select('issue status location pricing.customerOffer searchKm createdAt isScheduled scheduleDate customer').populate('customer', 'name').limit(300).lean(),
    ServiceRequest.find({ status: { $in: ACTIVE_STATUSES } }).select('issue status location pricing.finalPrice createdAt customer mechanic').populate('customer', 'name').populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name location' } }).limit(300).lean(),
    Mechanic.find({ verificationStatus: 'approved', isActive: true, 'availability.isAvailable': true }).select('user rating').populate('user', 'name location').limit(500).lean()
  ]);
  const busy = new Set(active.map((j) => String(j.mechanic?._id)));
  const at = (u) => (u?.location?.coordinates?.length === 2 && u.location.coordinates.some(Boolean) ? u.location.coordinates : null);
  res.json({
    jobs: [...open, ...active].map((j) => ({ _id: j._id, issue: j.issue, status: j.status, at: j.location.coordinates, address: j.location.address, price: j.pricing?.finalPrice || j.pricing?.customerOffer, customer: j.customer?.name, mechanic: j.mechanic?.user?.name, mechanicAt: at(j.mechanic?.user), searchKm: j.searchKm, createdAt: j.createdAt, scheduleDate: j.isScheduled ? j.scheduleDate : undefined })),
    mechanics: online.filter((m) => at(m.user)).map((m) => ({ _id: m._id, name: m.user.name, at: at(m.user), busy: busy.has(String(m._id)), rating: m.rating?.count ? Math.round(m.rating.average * 10) / 10 : null }))
  });
}));

// @route   PUT /api/admin/users/:id/ban  { banned, reason }
// @desc    Shut an account out, or let it back in
router.put('/users/:id/ban', [param('id').isMongoId(), body('banned').isBoolean({ strict: true }), body('reason').if(body('banned').equals('true')).trim().isLength({ min: 5, max: 300 }).withMessage('Write why, for your own records')], validate, asyncHandler(async (req, res) => {
  const { banned, reason } = req.body;
  const user = await User.findById(req.params.id);
  if (!user || user.role === 'admin') return res.status(404).json({ message: 'Account not found' });
  if (banned && !(reason?.length >= 5)) return res.status(400).json({ message: 'Write why, for your own records' });
  const mechanic = await Mechanic.findOne({ user: user._id }).select('_id');
  if (banned && (await hasOpenRequest(user._id) || (mechanic && await hasActiveJob(mechanic._id)))) return res.status(409).json({ message: 'This person is on a job right now. Finish or cancel it first.' });
  await User.updateOne({ _id: user._id }, banned ? { $set: { isActive: false, ban: { at: new Date(), reason, by: req.user._id } } } : { $set: { isActive: true }, $unset: { ban: 1 } });
  if (mechanic) {
    await Mechanic.updateOne({ _id: mechanic._id }, { $set: { isActive: !banned, ...(banned ? { 'availability.isAvailable': false } : {}) } });
    if (banned) await require('../utils/offers').withdrawOffers(req.app.get('io'), mechanic._id);
  }
  await cacheService.del('admin:dashboard:stats');
  return res.json({ message: banned ? 'This account can’t be used any more' : 'This account can be used again' });
}));

// @route   GET /api/admin/cancellations
// @desc    Cancellation fees customers still owe, and jobs mechanics cancelled at the car
router.get('/cancellations', asyncHandler(async (req, res) => {
  const jobs = await ServiceRequest.find({ $or: [{ 'cancellation.fee.status': { $in: ['due', 'collecting'] } }, { 'cancellation.review': 'open' }] })
    .select('issue cancellation cancellationReason customer mechanic').sort({ 'cancellation.at': -1 }).limit(200)
    .populate('customer', 'name phone').populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name phone' } }).lean();
  const view = (j) => ({ _id: j._id, issue: j.issue, at: j.cancellation.at, reason: j.cancellationReason, customer: j.customer, mechanic: j.mechanic?.user, fee: j.cancellation.fee });
  res.json({ fees: jobs.filter((j) => ['due', 'collecting'].includes(j.cancellation.fee?.status)).map(view), reviews: jobs.filter((j) => j.cancellation.review === 'open').map(view) });
}));

// @route   PUT /api/admin/cancellations/:id  { waive: true } or { fair: true|false }
router.put('/cancellations/:id', [param('id').isMongoId(), body('waive').optional().isBoolean({ strict: true }), body('fair').optional().isBoolean({ strict: true })], validate, asyncHandler(async (req, res) => {
  if (req.body.waive) {
    const done = await ServiceRequest.updateOne({ _id: req.params.id, 'cancellation.fee.status': 'due' }, { $set: { 'cancellation.fee.status': 'waived' } });
    return done.modifiedCount ? res.json({ message: 'The customer doesn’t have to pay this' }) : res.status(404).json({ message: 'This fee is already on a bill or settled' });
  }
  const { fair } = req.body;
  if (fair === undefined) return res.status(400).json({ message: 'Choose what to do' });
  // A good reason doesn't count against them.
  const job = await ServiceRequest.findOneAndUpdate({ _id: req.params.id, 'cancellation.review': 'open' }, { $set: { 'cancellation.review': fair ? 'fair' : 'unfair', ...(fair ? { 'cancellation.late': false } : {}) } });
  if (!job) return res.status(404).json({ message: 'This was already decided' });
  if (fair) {
    const m = await Mechanic.findById(job.mechanic);
    if (m) {
      const at = +job.cancellation.at;
      m.letDowns = (m.letDowns || []).filter((d) => Math.abs(+d - at) > 60_000);
      m.updateRating();
      await m.save();
    }
  }
  return res.json({ message: fair ? 'It no longer counts against the mechanic' : 'It stays on the mechanic’s record' });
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
  // Online and transfer orders are packed and shipped only once paid; cash-on-delivery orders are paid on arrival.
  if (['processing', 'shipped', 'delivered'].includes(status) && order.paymentMethod && order.paymentMethod !== 'cod' && order.paymentStatus !== 'paid') {
    return res.status(400).json({ message: 'This order is waiting for its payment. Start packing once it’s paid.' });
  }
  if (status === 'cancelled') {
    await Promise.all(order.items.map((i) => SparePart.updateOne({ _id: i.part }, { $inc: { stock: i.quantity } })));
    stockAdded(order.items.map((i) => i.part));
    require('../middleware/cacheResponse').clearPartsCache();
    await require('../utils/orderExtras').restoreOrderExtras(order);
  }
  order.orderStatus = status;
  if (status === 'delivered') order.deliveredAt = new Date();
  if (status === 'delivered' && order.paymentStatus === 'pending') {
    order.paymentStatus = 'paid'; // cash on delivery collected
    require('../utils/referrals').maybeRewardReferral(order.user);
  }
  await order.save();
  await cacheService.del('admin:dashboard:stats');

  const ref = `#${String(order._id).slice(-6).toUpperCase()}`;
  const orderNote = {
    processing: { title: say('Order {ref} is being packed', { ref }), body: say('We’re getting your parts ready to ship.') },
    shipped: { title: say('Order {ref} is on its way', { ref }), body: order.paymentStatus === 'paid' ? say('Your parts have shipped. It’s already paid.') : say('Your parts have shipped. Pay cash when they arrive.') },
    delivered: { title: say('Order {ref} delivered', { ref }), body: say('Your parts have arrived. Thanks for shopping with MechaSpare.') },
    cancelled: { title: say('Order {ref} cancelled', { ref }), body: say('Your order was cancelled. Contact support if this is unexpected.') }
  }[status];
  if (status === 'delivered' && order.fitting?.price && !order.fitting.serviceRequest) {
    orderNote.body = say('Your parts have arrived. Open your orders and tap “Send my mechanic” when you’re ready to have them fitted.');
  }
  if (orderNote) push.toUser(order.user, { ...orderNote, url: '/history?tab=orders', tag: `order-${order._id}` });

  res.json({ message: `Order marked ${status}`, order });
}));

// @route   PUT /api/admin/orders/:id/transfer  { received }
// @desc    Say whether a customer's transfer arrived in the shop's account
router.put('/orders/:id/transfer', [param('id').isMongoId(), body('received').isBoolean({ strict: true })], validate, asyncHandler(async (req, res) => {
  const { received } = req.body;
  const { TRANSFER_WINDOW_MS, tellCustomer } = require('../utils/transfers');
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, paymentMethod: 'transfer', paymentStatus: 'pending', orderStatus: { $ne: 'cancelled' }, 'transfer.sentAt': { $ne: null } },
    received
      ? { $set: { paymentStatus: 'paid' } }
      : { $unset: { 'transfer.sentAt': 1, 'transfer.reference': 1 }, $set: { 'transfer.dueAt': new Date(Date.now() + TRANSFER_WINDOW_MS) } },
    { returnDocument: 'after' }
  );
  if (!order) return res.status(400).json({ message: 'This order isn’t waiting for a transfer check' });
  if (received) require('../utils/referrals').maybeRewardReferral(order.user);
  await cacheService.del('admin:dashboard:stats');
  tellCustomer(order, received).catch((err) => console.error(`Transfer notice failed: ${err.message}`));
  return res.json({ order });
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

// @route   PATCH /api/admin/spare-parts/:id  { price, stock, isActive }
// @desc    Change only what is sent, so a sale made meanwhile isn't overwritten by old details
router.patch('/spare-parts/:id([0-9a-fA-F]{24})', [
  body('price').optional().isFloat({ min: 1, max: 10_000_000 }).withMessage('Enter a price in rupees'),
  body('stock').optional().isInt({ min: 0, max: 100_000 }).withMessage('Stock must be a whole number'),
  body('isActive').optional().isBoolean()
], validate, asyncHandler(async (req, res) => {
  const update = {};
  if (req.body.price !== undefined) update.price = Number(req.body.price);
  if (req.body.stock !== undefined) update.stock = Number(req.body.stock);
  if (req.body.isActive !== undefined) update.isActive = req.body.isActive === true || req.body.isActive === 'true';
  const sparePart = await SparePart.findByIdAndUpdate(req.params.id, { $set: update }, { returnDocument: 'after', runValidators: true });
  if (!sparePart) return res.status(404).json({ message: 'Part not found' });
  if (sparePart.stock > 0) stockAdded([sparePart._id]);
  require('../middleware/cacheResponse').clearPartsCache();
  return res.json({ sparePart });
}));

// @route   GET /api/admin/backups
// @desc    Database backups on the server, newest first
router.get('/backups', asyncHandler(async (req, res) => {
  const backups = listBackups().map(({ dir, ...b }) => b);
  res.json({
    backups,
    keep: BACKUP_KEEP,
    enabled: process.env.BACKUP_ENABLED !== 'false',
    schedule: process.env.BACKUP_CRON || '0 3 * * *',
    offsite: offsiteEnabled(),
    lastDownloadAt: (await Settings.current()).lastBackupDownloadAt || null
  });
}));

// @route   POST /api/admin/backups/download  { password }
// @desc    A fresh backup as one file to keep on your own computer. It holds
//          everyone's data, so the password is asked again.
router.post('/backups/download', downloadLimiter, [body('password').isString().notEmpty().withMessage('Enter your password')], validate, asyncHandler(async (req, res) => {
  const admin = await User.findById(req.user._id).select('+password');
  if (!admin || !(await admin.comparePassword(req.body.password))) return res.status(400).json({ message: 'That password is not correct' });
  const b = await createBackup({ reason: 'download' });
  res.set({ 'Content-Type': 'application/x-tar', 'Content-Disposition': `attachment; filename="${b.name}.tar"`, 'Cache-Control': 'no-store', 'Content-Encoding': 'identity' });
  await pipeline(Readable.from(backupTar(b)), res);
  await Settings.updateOne({ key: 'platform' }, { $set: { lastBackupDownloadAt: new Date() } });
  Settings.clearCache();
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

// ---------------------------------------------------------------------------
// Platform settings
// ---------------------------------------------------------------------------
const SETTING_RULES = {
  commissionPercent: [0, 50], shippingFee: [0, 10000], freeShippingOver: [0, 1000000], referralReward: [0, 5000], minCustomerOffer: [0, 100000],
  priceJumpStart: [0, 100000], priceTyreChange: [0, 100000], priceOilChange: [0, 100000], priceCheckup: [0, 100000], priceFitting: [0, 100000],
  towBase: [0, 100000], towPerKm: [0, 5000], cancelLimit: [0, 20], guaranteeDays: [0, 90], returnDays: [0, 60],
  offerSeconds: [15, 600], requestMinutes: [2, 120], ringSeconds: [10, 600], nightPercent: [0, 100], demandPercent: [0, 100],
  vehicleMotorcycle: [10, 300], vehicleRickshaw: [10, 300], vehicleSuv: [10, 300], vehicleVan: [10, 300], vehicleTruck: [10, 400],
  travelFee: [0, 5000], visitFee: [0, 10000], walletMinimum: [-50000, 10000], selfieDays: [0, 90]
};

router.get('/settings', asyncHandler(async (req, res) => {
  res.json({ settings: await Settings.current() });
}));

const phoneRule = (k, name) => body(k).optional().isString().trim().custom((v) => v === '' || /^\+?[\d\s-]{10,20}$/.test(v)).withMessage(`Enter a valid ${name}, such as +92 300 1234567`);
const CONTACT_FIELDS = ['supportPhone', 'supportWhatsapp', 'supportEmail', 'supportHours'];

router.put('/settings', [
  ...Object.entries(SETTING_RULES).map(([k, [min, max]]) => body(k).optional().isFloat({ min, max }).withMessage(`${k} must be between ${min} and ${max}`)),
  body('limitPrices').optional().isBoolean({ strict: true }),
  body('jobsOff').optional().isArray({ max: 20 }), body('jobsOff.*').isString().matches(/^[a-z_]{2,20}$/),
  phoneRule('supportPhone', 'phone number'),
  phoneRule('supportWhatsapp', 'WhatsApp number'),
  body('supportEmail').optional().isString().trim().if((v) => v !== '').isEmail().withMessage('Enter a valid email address'),
  body('supportHours').optional().isString().trim().isLength({ max: 60 }).withMessage('Keep the opening hours under 60 characters'),
  body('transferAccounts').optional().isArray({ max: 5 }).withMessage('Add up to 5 accounts'),
  body('transferAccounts.*.method').isString().trim().isLength({ min: 2, max: 40 }).withMessage('Enter the bank or wallet name'),
  body('transferAccounts.*.title').isString().trim().isLength({ min: 2, max: 60 }).withMessage('Enter the name on the account'),
  body('transferAccounts.*.number').isString().trim().matches(/^[A-Za-z0-9 -]{6,40}$/).withMessage('Enter a valid account number')
], validate, asyncHandler(async (req, res) => {
  const update = {};
  Object.keys(SETTING_RULES).forEach((k) => { if (req.body[k] !== undefined) update[k] = Number(req.body[k]); });
  if (req.body.limitPrices !== undefined) update.limitPrices = req.body.limitPrices;
  if (req.body.jobsOff) update.jobsOff = [...new Set(req.body.jobsOff)];
  CONTACT_FIELDS.forEach((k) => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
  if (req.body.transferAccounts) update.transferAccounts = req.body.transferAccounts.map(({ method, title, number }) => ({ method, title, number }));
  const settings = await Settings.findOneAndUpdate({ key: 'platform' }, { $set: { ...update, updatedBy: req.user._id } }, { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }).lean();
  Settings.clearCache();
  res.json({ settings });
}));

// ---------------------------------------------------------------------------
// Analytics overview for charts
// ---------------------------------------------------------------------------
router.get('/analytics/overview', [query('days').optional().isInt({ min: 7, max: 180 })], validate, asyncHandler(async (req, res) => {
  const days = Number(req.query.days || 30);
  const since = new Date(Date.now() - days * 86400_000);
  const dayKey = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+05:00' } };

  const [jobsByDay, ordersByDay, statusCounts, responseTimes, topMechanics, byHour, byCity] = await Promise.all([
    ServiceRequest.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: {
      _id: dayKey, requests: { $sum: 1 },
      completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      revenue: { $sum: { $cond: [{ $eq: ['$payment.status', 'paid'] }, '$payment.amount', 0] } }
    } }]),
    Order.aggregate([{ $match: { createdAt: { $gte: since }, orderStatus: { $ne: 'cancelled' } } }, { $group: {
      _id: dayKey, orders: { $sum: 1 }, revenue: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$total', 0] } }
    } }]),
    ServiceRequest.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    // Minutes from request to first offer.
    ServiceRequest.aggregate([
      { $match: { createdAt: { $gte: since }, 'bids.0': { $exists: true } } },
      { $project: { mins: { $divide: [{ $subtract: [{ $min: '$bids.createdAt' }, '$createdAt'] }, 60000] } } },
      { $group: { _id: null, avg: { $avg: '$mins' }, n: { $sum: 1 } } }
    ]),
    ServiceRequest.aggregate([
      { $match: { createdAt: { $gte: since }, status: 'completed', mechanic: { $ne: null } } },
      { $group: { _id: '$mechanic', jobs: { $sum: 1 }, revenue: { $sum: { $ifNull: ['$payment.amount', '$pricing.finalPrice'] } }, rating: { $avg: '$rating.customerRating' } } },
      { $sort: { jobs: -1 } }, { $limit: 5 },
      { $lookup: { from: 'mechanics', localField: '_id', foreignField: '_id', as: 'm' } },
      { $lookup: { from: 'users', localField: 'm.user', foreignField: '_id', as: 'u' } },
      { $project: { jobs: 1, revenue: 1, rating: 1, name: { $arrayElemAt: ['$u.name', 0] } } }
    ]),
    ServiceRequest.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { $hour: { date: '$createdAt', timezone: '+05:00' } }, count: { $sum: 1 } } }]),
    ServiceRequest.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { $ifNull: ['$location.city', { $trim: { input: { $arrayElemAt: [{ $split: [{ $ifNull: ['$location.address', 'Unknown'] }, ','] }, -1] } } }] }, count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 8 }])
  ]);

  // Minutes from request to booking, and why jobs were cancelled.
  const [match, reasons] = await Promise.all([
    ServiceRequest.aggregate([
      { $match: { createdAt: { $gte: since }, acceptedAt: { $ne: null }, isScheduled: { $ne: true } } },
      { $group: { _id: null, avg: { $avg: { $divide: [{ $subtract: ['$acceptedAt', '$createdAt'] }, 60000] } } } }
    ]),
    ServiceRequest.aggregate([
      { $match: { createdAt: { $gte: since }, status: 'cancelled' } },
      { $group: { _id: { by: '$cancellation.by', reason: '$cancellationReason' }, count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 10 }
    ])
  ]);

  const series = [];
  for (let d = 0; d < days; d += 1) {
    const date = new Date(Date.now() - (days - 1 - d) * 86400_000 + 5 * 3600_000).toISOString().slice(0, 10);
    const j = jobsByDay.find((x) => x._id === date) || {};
    const o = ordersByDay.find((x) => x._id === date) || {};
    series.push({ date, requests: j.requests || 0, completed: j.completed || 0, jobRevenue: j.revenue || 0, orders: o.orders || 0, orderRevenue: o.revenue || 0 });
  }
  const totals = series.reduce((t, x) => ({ requests: t.requests + x.requests, completed: t.completed + x.completed, revenue: t.revenue + x.jobRevenue + x.orderRevenue, orders: t.orders + x.orders }), { requests: 0, completed: 0, revenue: 0, orders: 0 });
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: byHour.find((x) => x._id === h)?.count || 0 }));
  res.json({
    days, series, totals,
    completionRate: totals.requests ? Math.round((totals.completed / totals.requests) * 100) : 0,
    avgMinutesToMatch: match[0] ? Math.round(match[0].avg * 10) / 10 : null,
    cancelReasons: reasons.map((r) => ({ by: r._id.by || 'unknown', reason: r._id.reason || 'No reason provided', count: r.count })),
    avgMinutesToFirstOffer: responseTimes[0] ? Math.round(responseTimes[0].avg * 10) / 10 : null,
    statusCounts: Object.fromEntries(statusCounts.map((s) => [s._id, s.count])),
    topMechanics: topMechanics.map((m) => ({ name: m.name || 'Mechanic', jobs: m.jobs, revenue: m.revenue || 0, rating: m.rating ? Math.round(m.rating * 10) / 10 : null })),
    hours,
    cities: byCity.map((c) => ({ city: c._id, count: c.count }))
  });
}));

module.exports = router;
