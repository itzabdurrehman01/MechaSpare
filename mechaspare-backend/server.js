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
process.env.NODE_ENV = process.env.NODE_ENV || 'development';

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

// Import error handler
const { errorHandler } = require('./middleware/errorHandler');

const app = express();
const server = http.createServer(app);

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
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

// Initialize Socket.io
const io = socketIo(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST']
  }
});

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
app.set('redisClient', redisClient);

// Security middleware
app.use(helmet());
app.use(compression());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// CORS configuration
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Connect to MongoDB with error handling
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mechaspare')
.then(() => {
  logger.info('MongoDB connected successfully');
})
.catch(err => {
  logger.error('MongoDB connection error:', err);
  console.error('\n\x1b[31m%s\x1b[0m', '***************************************************');
  console.error('\x1b[31m%s\x1b[0m', 'ERROR: MongoDB Connection Failed');
  console.error('\x1b[31m%s\x1b[0m', '***************************************************');
  console.error('\x1b[33m%s\x1b[0m', 'Please ensure MongoDB is installed and running on your system.');
  console.error('\x1b[33m%s\x1b[0m', 'Default URI: mongodb://localhost:27017/mechaspare');
  console.error('\x1b[33m%s\x1b[0m', 'To install MongoDB: https://www.mongodb.com/try/download/community');
  console.error('\n');
  
  // Don't exit in development, but log the error
  if (process.env.NODE_ENV === 'production') {
    logger.error('Fatal: Cannot connect to MongoDB. Exiting...');
    process.exit(1);
  }
});

// Handle MongoDB connection events
mongoose.connection.on('error', (err) => {
  logger.error('MongoDB connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB disconnected. Attempting to reconnect...');
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/mechanics', mechanicRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/spare-parts', sparePartsRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/cart', cartRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV 
  });
});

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
app.use(errorHandler);

// Socket.io connection handling with error handling
io.on('connection', (socket) => {
  logger.info(`User connected: ${socket.id}`);

  // Error handling for socket
  socket.on('error', (error) => {
    logger.error(`Socket error for ${socket.id}:`, error);
  });

  // Join user to their personal room
  socket.on('join-user-room', (userId) => {
    try {
      if (!userId) {
        logger.warn(`Invalid userId for join-user-room: ${userId}`);
        return;
      }
    socket.join(`user-${userId}`);
    logger.info(`User ${userId} joined their room`);
    } catch (error) {
      logger.error(`Error joining user room:`, error);
    }
  });

  // Join mechanic to their room
  socket.on('join-mechanic-room', (mechanicId) => {
    try {
      if (!mechanicId) {
        logger.warn(`Invalid mechanicId for join-mechanic-room: ${mechanicId}`);
        return;
      }
    socket.join(`mechanic-${mechanicId}`);
    logger.info(`Mechanic ${mechanicId} joined their room`);
    } catch (error) {
      logger.error(`Error joining mechanic room:`, error);
    }
  });

  // Join service room for real-time updates
  socket.on('join-service-room', (serviceId) => {
    try {
      if (!serviceId) {
        logger.warn(`Invalid serviceId for join-service-room: ${serviceId}`);
        return;
      }
    socket.join(`service-${serviceId}`);
    logger.info(`User joined service room: ${serviceId}`);
    } catch (error) {
      logger.error(`Error joining service room:`, error);
    }
  });

  // Handle service status updates
  socket.on('service-status-update', (data) => {
    try {
      const { serviceId, status, userId, mechanicId } = data || {};
      
      if (!serviceId || !status) {
        logger.warn('Invalid service-status-update data:', data);
        return;
      }
    
    // Notify all users in the service room
    io.to(`service-${serviceId}`).emit('service-updated', {
      serviceId,
      status,
      timestamp: new Date()
    });

    // Notify specific user and mechanic
    if (userId) {
      io.to(`user-${userId}`).emit('service-notification', {
        serviceId,
        status,
        message: `Service status updated to: ${status}`
      });
    }

    if (mechanicId) {
      io.to(`mechanic-${mechanicId}`).emit('service-notification', {
        serviceId,
        status,
        message: `Service status updated to: ${status}`
      });
      }
    } catch (error) {
      logger.error('Error handling service-status-update:', error);
    }
  });

  // Handle location updates
  socket.on('location-update', (data) => {
    try {
      const { userId, mechanicId, location, serviceId } = data || {};
    
      if (!serviceId || !location) {
        logger.warn('Invalid location-update data:', data);
        return;
      }
      
      io.to(`service-${serviceId}`).emit('location-updated', {
        userId,
        mechanicId,
        location,
        timestamp: new Date()
      });
    } catch (error) {
      logger.error('Error handling location-update:', error);
    }
  });

  // Handle chat messages
  socket.on('chat-message', (data) => {
    try {
      const { serviceId, senderId, senderType, message } = data || {};
      
      if (!serviceId || !message) {
        logger.warn('Invalid chat-message data:', data);
        return;
      }
    
    io.to(`service-${serviceId}`).emit('new-message', {
      senderId,
      senderType,
      message,
      timestamp: new Date()
    });
    } catch (error) {
      logger.error('Error handling chat-message:', error);
    }
  });

  socket.on('disconnect', (reason) => {
    logger.info(`User disconnected: ${socket.id}, reason: ${reason}`);
  });
});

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

const PORT = process.env.PORT || 5001;

server.listen(PORT, () => {
  logger.info(`Server is running on port ${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV}`);
  logger.info(`Socket.io server initialized`);
});

// Handle server errors
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    logger.error(`Port ${PORT} is already in use. Please use a different port.`);
  } else {
    logger.error('Server error:', error);
  }
  process.exit(1);
});

module.exports = { app, server, io };

// Global error safety nets
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception:', err);
});

