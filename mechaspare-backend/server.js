// Error tracking must load before everything else.
require('./instrument');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const http = require('http');
const socketIo = require('socket.io');
const redis = require('redis');
const winston = require('winston');
require('dotenv').config();
const serverless = require('./utils/serverless');
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
// Render tells the server its own address.
if (process.env.RENDER_EXTERNAL_URL) {
  process.env.FRONTEND_URL = process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL;
  process.env.BACKEND_PUBLIC_URL = process.env.BACKEND_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL;
}

// So does Vercel, where only the temporary folder can be written to.
if (serverless.enabled()) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (host) process.env.BACKEND_PUBLIC_URL = process.env.BACKEND_PUBLIC_URL || `https://${host}`;
  process.env.TRUST_PROXY = process.env.TRUST_PROXY || '1';
  process.env.STORAGE_DRIVER = process.env.STORAGE_DRIVER || 'mongo';
  process.env.BACKUP_DIR = process.env.BACKUP_DIR || '/tmp/backups';
  process.env.BACKUP_ENABLED = 'false'; // no automatic ones; admins can still download a backup
}

// Refuse to run in production with settings that would make it unsafe.
if (process.env.NODE_ENV === 'production') {
  const problems = [];
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || /change|secret|example/i.test(process.env.JWT_SECRET)) problems.push('JWT_SECRET must be a long random string (32+ characters)');
  if (!process.env.MONGODB_URI) problems.push('MONGODB_URI is not set');
  if (!process.env.FRONTEND_URL) problems.push('FRONTEND_URL is not set (the website address, for CORS and payment returns)');
  if (problems.length) {
    console.error(`\nMechaSpare will not start in production:\n  - ${problems.join('\n  - ')}\n`);
    process.exit(1);
  }
}

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const mechanicRoutes = require('./routes/mechanics');
const serviceRoutes = require('./routes/services');
const sparePartsRoutes = require('./routes/spareParts');
const paymentRoutes = require('./routes/payments');
const locationRoutes = require('./routes/locations');
const adminRoutes = require('./routes/admin');
const orderRoutes = require('./routes/orders');
const cartRoutes = require('./routes/cart');
const supportRoutes = require('./routes/support');
const pushRoutes = require('./routes/push');
const phoneRoutes = require('./routes/phone');
const uploadRoutes = require('./routes/uploads');
const garageRoutes = require('./routes/garage');
const shareRoutes = require('./routes/share');
const mechanicDocRoutes = require('./routes/mechanicDocs').router;
const promoRoutes = require('./routes/promos');
const disputeRoutes = require('./routes/disputes');
const callRoutes = require('./routes/calls');
const partImageRoutes = require('./routes/partImages');
const errorAlerts = require('./services/errorAlerts');
const path = require('path');

// Import error handler
const { errorHandler } = require('./middleware/errorHandler');
const { registerSocketHandlers } = require('./socket/socketHandlers');

const app = express();
const server = http.createServer(app);

// Behind a proxy (Caddy in production) every request arrives from the proxy's
// address. TRUST_PROXY is how many proxies to look past for the visitor's own
// address; without it all visitors would share one rate limit. Leave it unset
// when the API is reached directly, or callers could fake their address.
if (Number(process.env.TRUST_PROXY) > 0) app.set('trust proxy', Number(process.env.TRUST_PROXY));

// Ensure JWT secret exists (prevent runtime crashes during token generation)
if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV !== 'production') {
    process.env.JWT_SECRET = 'mechaspare-dev-secret-change-me';
    console.warn('[WARN] JWT_SECRET not set. Using a temporary development secret.');
  } else {
    console.error('[FATAL] JWT_SECRET is not set in production. Exiting.');
    process.exit(1);
  }
}

// Configure logger
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'mechaspare-backend' },
  transports: [
    ...(serverless.enabled() ? [] : [
      new winston.transports.File({ filename: 'logs/error.log', level: 'error', maxsize: 10 * 1024 * 1024, maxFiles: 5 }),
      new winston.transports.File({ filename: 'logs/combined.log', maxsize: 10 * 1024 * 1024, maxFiles: 5 })
    ]),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

// Who may call the API: the website (FRONTEND_URL, comma-separated for several)
// plus the MechaSpare mobile app, which runs from http://localhost on Android
// and capacitor://localhost on iOS.
const ALLOWED_ORIGINS = [
  ...(process.env.FRONTEND_URL || 'http://localhost:3000').split(',').map((o) => o.trim()).filter(Boolean),
  'http://localhost',
  'https://localhost',
  'capacitor://localhost'
];

// Settled once the database is connected (see below).
let databaseIsReady; let databaseFailed;
const dbReady = new Promise((resolve, reject) => { databaseIsReady = resolve; databaseFailed = reject; });
dbReady.catch(() => {}); // the failure itself is logged below

// Initialize Socket.io
const io = socketIo(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST']
  },
  ...(serverless.enabled() ? serverless.socketOptions(dbReady) : {})
});

// With several server instances behind a load balancer, Socket.IO events are
// shared through Redis so a customer and a mechanic on different instances still connect.
if (process.env.REDIS_URL) {
  const { createAdapter } = require('@socket.io/redis-adapter');
  const pub = redis.createClient({ url: process.env.REDIS_URL });
  const sub = pub.duplicate();
  Promise.all([pub.connect(), sub.connect()])
    .then(() => io.adapter(createAdapter(pub, sub)))
    .catch((err) => console.error(`Socket.IO Redis adapter off: ${err.message}`));
}

// Initialize Redis client (optional)
const enableRedis = String(process.env.ENABLE_REDIS || '').toLowerCase() === 'true' || !!process.env.REDIS_URL;
let redisClient = null;
if (enableRedis) {
  redisClient = redis.createClient({
    url: process.env.REDIS_URL || 'redis://localhost:6379'
  });

  redisClient.on('error', (err) => logger.error('Redis Client Error:', err));
  redisClient.on('connect', () => logger.info('Redis Client Connected'));
}

// Make io and redisClient available globally
app.set('io', io);
app.set('allowedOrigins', ALLOWED_ORIGINS);
app.set('redisClient', redisClient);

if (serverless.enabled()) app.use(serverless.middleware(dbReady, logger));

// Security middleware
// SERVE_WEBSITE: folder of the built website, when this server also serves it.
const websiteDir = process.env.SERVE_WEBSITE && path.resolve(process.env.SERVE_WEBSITE);
app.use(helmet({
  // The website loads map tiles and photos from other sites, and the map
  // provider needs to see which site is asking (same headers as nginx.conf).
  ...(websiteDir ? { contentSecurityPolicy: false } : {}),
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));
app.use(compression());

// Rate limiting
// A single browser session makes many API calls (dashboards, tracking, cart),
// so the general limit is generous; login/register get a much tighter one.
const isProduction = process.env.NODE_ENV === 'production';
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number(process.env.RATE_LIMIT_MAX) || (isProduction ? 1000 : 10000),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests from this IP, please try again later.' }
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || (isProduction ? 30 : 1000),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many tries. Please wait 15 minutes and try again.' }
});
app.use('/api/', limiter);
app.use(['/api/auth/login', '/api/auth/login-code', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password', '/api/support/tickets'], authLimiter);

// Actions that create work for other people (requests, offers, price changes).
// Per signed-in person when possible, so people sharing an IP don't block each other.
const actionLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: Number(process.env.ACTION_RATE_LIMIT_MAX) || (isProduction ? 60 : 1000),
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const auth = req.get('authorization') || '';
    return auth.startsWith('Bearer ') ? `t:${auth.slice(-24)}` : req.ip;
  },
  skip: (req) => req.method === 'GET',
  message: { success: false, message: 'You’re doing that too often. Please wait a few minutes.' }
});
app.use(['/api/mechanic-application', '/api/services/request', '/api/services/:serviceId/offer', '/api/mechanics/jobs/:jobId/bid', '/api/mechanics/jobs/:jobId/counter-offer', '/api/orders'], actionLimiter);

// CORS configuration
app.use(cors({
  origin: ALLOWED_ORIGINS,
  credentials: true
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Connect to MongoDB with error handling
// Local database: `docker compose up -d` in the project root (port 27018).
const connectToDatabase = () => mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27018/mechaspare', serverless.enabled() ? serverless.databaseOptions : {});
(serverless.enabled() ? serverless.retry(connectToDatabase) : connectToDatabase())
.then(async () => {
  logger.info('MongoDB connected successfully');
  if (serverless.enabled()) await serverless.retry(() => serverless.shareSockets(io));
  databaseIsReady();
  if (process.env.NODE_ENV !== 'test' && !serverless.enabled()) {
    require('./utils/mechanicRole').syncMechanicRoles()
      .then(({ toCustomer, toMechanic }) => { if (toCustomer || toMechanic) logger.info(`Mechanic roles corrected: ${toCustomer} to customer, ${toMechanic} to mechanic`); })
      .catch((err) => logger.error(`Checking mechanic roles failed: ${err.message}`));
  }
})
.catch(err => {
  databaseFailed(err);
  logger.error('MongoDB connection error:', err);
  console.error('\n\x1b[31m%s\x1b[0m', '***************************************************');
  console.error('\x1b[31m%s\x1b[0m', 'ERROR: MongoDB Connection Failed');
  console.error('\x1b[31m%s\x1b[0m', '***************************************************');
  console.error('\x1b[33m%s\x1b[0m', 'Please ensure MongoDB is installed and running on your system.');
  console.error('\x1b[33m%s\x1b[0m', 'Default URI: mongodb://localhost:27018/mechaspare (run: npm run db:up)');
  console.error('\x1b[33m%s\x1b[0m', 'To install MongoDB: https://www.mongodb.com/try/download/community');
  console.error('\n');
  
  // Don't exit in development, but log the error
  if (process.env.NODE_ENV === 'production') {
    logger.error('Fatal: Cannot connect to MongoDB. Exiting...');
    process.exit(1);
  }
});

// Notifications for people who don't have MechaSpare open.
require('./services/pushService').init(logger);
require('./services/smsService').setLogger(logger);
// Timers don't run on Vercel; utils/serverless.js runs the same jobs there.
if (!serverless.enabled()) {
  require('./utils/staleOrders').scheduleStaleOrderCleanup(logger);
  require('./utils/scheduledJobs').scheduleReminders(logger);
  require('./utils/scheduledJobs').scheduleGuarantees(logger);
  require('./utils/scheduledJobs').scheduleWiderSearch(io, logger);
  require('./utils/carReminders').scheduleCarReminders(logger);
  require('./utils/stockAlerts').scheduleStockAlerts(logger);
  require('./services/mailer').scheduleRetries(logger);
  require('./utils/backupReminder').scheduleBackupReminder(logger);
  require('./services/areaPrices').scheduleTraining(logger);
  // Daily database backups (plus one at startup if the last is over a day old).
  require('./utils/backup').scheduleBackups(logger);
}

// Handle MongoDB connection events
mongoose.connection.on('error', (err) => {
  logger.error('MongoDB connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB disconnected. Attempting to reconnect...');
});

// Routes
app.use('/api/auth/phone', phoneRoutes);
app.use('/api/auth/two-factor', require('./routes/twoFactor'));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/mechanics', mechanicRoutes);
app.use('/api/mechanic-application', require('./routes/mechanicApplication'));
app.use('/api/services', serviceRoutes);
// Catalogue reads are cached for 30 seconds (cleared when parts or stock change).
app.use('/api/spare-parts', require('./middleware/cacheResponse').cacheResponse('parts:', 30));
app.use('/api/spare-parts', sparePartsRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/garage', garageRoutes);
app.use('/api/share', shareRoutes);
app.use('/api/mechanic-docs', mechanicDocRoutes);
app.use('/api/promos', promoRoutes);
app.use('/api/job-rules', require('./routes/jobRules'));
app.use('/api/safety', require('./routes/safety'));
app.use('/api/area-prices', require('./routes/areaPrices'));
// Prices the website shows before checkout (delivery fee etc.).
app.get('/api/settings/public', async (req, res, next) => {
  try {
    const s = await require('./models/Settings').current();
    res.json({ shippingFee: s.shippingFee, freeShippingOver: s.freeShippingOver, referralReward: s.referralReward, minCustomerOffer: s.minCustomerOffer, returnDays: s.returnDays, jobsOff: s.jobsOff || [], travelFee: s.travelFee, visitFee: s.visitFee, offerSeconds: s.offerSeconds,
      ...(await require('./utils/fixedJobs').priceList()),
      contact: { phone: s.supportPhone || '', whatsapp: s.supportWhatsapp || '', email: s.supportEmail || '', hours: s.supportHours || '' } });
  } catch (err) { next(err); }
});
// Spare parts for Google. The website serves it at /sitemap-parts.xml.
// Vercel keeps a copy and refreshes it in the background: a waking server is too slow for Google.
app.get('/api/sitemap-parts.xml', async (req, res, next) => {
  try {
    const site = (process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0].trim().replace(/\/$/, '');
    const parts = await require('./models/SparePart').find({ isActive: true }).select('updatedAt').sort({ _id: 1 }).limit(45000).lean();
    res.set({ 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=604800' }).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${parts.map((p) => `  <url><loc>${site}/spare-parts/${p._id}</loc>${p.updatedAt ? `<lastmod>${p.updatedAt.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
  } catch (err) { next(err); }
});
// The app compares this with its own build to offer an update.
app.get('/api/app/latest', async (req, res) => { res.json({ android: await require('./utils/appRelease').latestApp() }); });
app.use('/api/disputes', disputeRoutes);
app.use('/api/returns', require('./routes/returns'));
app.use('/api/payouts', require('./routes/payouts'));
app.use('/api/wallet', require('./routes/wallet'));
app.use('/api/receipts', require('./routes/receipts'));
app.use('/api/errors', require('./routes/errors'));
app.use('/api/calls', callRoutes);
app.use('/api/spare-parts', partImageRoutes);

// Uploaded part photos. The frontend runs on another origin, so allow cross-origin image loads.
app.use('/uploads', (req, res, next) => {
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}, require('./services/storage').serveFromDb, express.static(path.join(__dirname, 'uploads'), { maxAge: '7d', fallthrough: false }));

// Health check endpoint
app.get('/api/health', async (req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const conn = mongoose.connection;
  // Public address: in production say only whether it's up (details are in the admin panel).
  if (process.env.NODE_ENV === 'production') {
    const ok = conn.readyState === 1;
    return res.status(ok ? 200 : 503).json({ status: ok ? 'OK' : 'DATABASE_UNAVAILABLE' });
  }
  const database = { state: states[conn.readyState] || 'unknown', name: conn.name, host: conn.host, port: conn.port };
  if (conn.readyState === 1) {
    try {
      const names = ['users', 'mechanics', 'serviceRequests', 'orders', 'spareParts', 'tickets'];
      const models = ['User', 'Mechanic', 'ServiceRequest', 'Order', 'SparePart', 'Ticket'];
      const counts = await Promise.all(models.map((m) => (mongoose.models[m] ? mongoose.models[m].estimatedDocumentCount() : 0)));
      database.records = Object.fromEntries(names.map((n, i) => [n, counts[i]]));
    } catch (e) { /* counts are best-effort */ }
  }
  return res.status(conn.readyState === 1 ? 200 : 503).json({
    status: conn.readyState === 1 ? 'OK' : 'DATABASE_UNAVAILABLE',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    database
  });
});

// The website, when it isn't served separately. Unknown addresses get index.html,
// because the pages are routed in the browser.
if (websiteDir) {
  app.use((req, res, next) => {
    res.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    next();
  }, express.static(websiteDir, {
    index: false,
    setHeaders: (res, file) => res.set('Cache-Control', file.includes(`${path.sep}static${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache')
  }));
  app.get(/^\/(?!api\/|uploads\/|socket\.io\/|static\/)/, (req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile(path.join(websiteDir, 'index.html'));
  });
}

// 404 handler (must be before error handler, after all routes)
app.use('*', (req, res) => {
  res.status(404).json({ 
    success: false,
    message: 'Route not found',
    path: req.originalUrl,
    timestamp: new Date().toISOString()
  });
});

// Error handling middleware (must be last)
if (process.env.SENTRY_DSN) require('@sentry/node').setupExpressErrorHandler(app);
app.use(errorHandler);

// Socket.io: JWT auth on connect, then per-room access checks
registerSocketHandlers(io, logger);

// Handle Socket.io server errors
io.on('error', (error) => {
  logger.error('Socket.io server error:', error);
});

// Connect to Redis (if enabled) with error handling
if (redisClient) {
  redisClient.connect()
    .then(() => {
      logger.info('Redis connected successfully');
    })
    .catch((err) => {
      logger.error('Redis connect error:', err);
      // Don't exit if Redis fails, it's optional
      logger.warn('Continuing without Redis cache...');
    });
  
  // Handle Redis errors
  redisClient.on('error', (err) => {
    logger.error('Redis client error:', err);
  });
  
  redisClient.on('reconnecting', () => {
    logger.info('Redis reconnecting...');
  });
} else {
  logger.info('Redis disabled. Set ENABLE_REDIS=true or provide REDIS_URL to enable.');
}

const PORT = process.env.PORT || 5000;

// Vercel opens the port itself, on the server exported below.
if (!serverless.enabled()) {
  server.listen(PORT, () => {
    logger.info(`Server is running on port ${PORT}`);
    logger.info(`Environment: ${process.env.NODE_ENV}`);
    logger.info(`Socket.io server initialized`);
  });
}

// Handle server errors
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    logger.error(`Port ${PORT} is already in use. Please use a different port.`);
  } else {
    logger.error('Server error:', error);
  }
  process.exit(1);
});

module.exports = serverless.enabled() ? server : { app, server, io };

// Global error safety nets
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection:', reason);
  errorAlerts.report({ message: reason?.message || String(reason), where: 'Background task', stack: reason?.stack });
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception:', err);
  errorAlerts.report({ message: err.message, where: 'Background task', stack: err.stack });
});

