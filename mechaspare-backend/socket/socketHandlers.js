const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceRequest = require('../models/ServiceRequest');

const sameId = (a, b) => a != null && b != null && String(a) === String(b);

// Read the JWT from the handshake: `io(url, { auth: { token } })`,
// or an `Authorization: Bearer <token>` header for non-browser clients.
const getHandshakeToken = (socket) => {
  const { auth = {}, headers = {} } = socket.handshake || {};
  if (auth.token) return String(auth.token).replace(/^Bearer\s+/i, '');
  if (headers.authorization) return String(headers.authorization).replace(/^Bearer\s+/i, '');
  return null;
};

// Socket.io middleware: reject connections without a valid token for an active user.
const authenticateSocket = async (socket, next) => {
  try {
    const token = getHandshakeToken(socket);
    if (!token) return next(new Error('Authentication required'));

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('_id role isActive');
    if (!user || !user.isActive) return next(new Error('Authentication failed'));

    let mechanicId = null;
    if (user.role === 'mechanic') {
      const mechanic = await Mechanic.findOne({ user: user._id }).select('_id');
      mechanicId = mechanic ? String(mechanic._id) : null;
    }

    socket.data.user = { id: String(user._id), role: user.role, mechanicId };
    socket.data.services = new Set(); // service rooms this socket is allowed in
    next();
  } catch (error) {
    next(new Error('Authentication failed'));
  }
};

// Customer who owns the request, assigned mechanic, a mechanic who bid on it, or an admin.
const canAccessService = (user, service) => {
  if (user.role === 'admin') return true;
  if (sameId(service.customer, user.id)) return true;
  if (!user.mechanicId) return false;
  if (sameId(service.mechanic, user.mechanicId)) return true;
  return (service.bids || []).some((bid) => sameId(bid.mechanic, user.mechanicId));
};

// Push the message to the other person, unless they have this job open right now.
const notifyChatRecipient = async (io, serviceId, sender, text) => {
  const service = await ServiceRequest.findById(serviceId).select('customer mechanic').lean();
  if (!service) return;
  const fromCustomer = sameId(service.customer, sender.id);
  let recipientUserId = null;
  if (fromCustomer && service.mechanic) {
    const m = await Mechanic.findById(service.mechanic).select('user').lean();
    recipientUserId = m?.user;
  } else if (!fromCustomer) {
    recipientUserId = service.customer;
  }
  if (!recipientUserId) return;

  const watching = (await io.in(`service-${serviceId}`).fetchSockets())
    .some((s) => sameId(s.data?.user?.id, recipientUserId));
  if (watching) return;

  const senderDoc = await User.findById(sender.id).select('name').lean();
  const push = require('../services/pushService');
  push.toUser(recipientUserId, {
    title: `Message from ${(senderDoc?.name || (fromCustomer ? 'your customer' : 'your mechanic')).split(' ')[0]}`,
    body: text.length > 140 ? `${text.slice(0, 137)}…` : text,
    url: fromCustomer ? '/mechanic/jobs' : `/track/${serviceId}`,
    tag: `chat-${serviceId}`
  });
};

const registerSocketHandlers = (io, logger) => {
  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    const user = socket.data.user;
    logger.info(`User connected: ${socket.id} (user ${user.id}, ${user.role})`);

    // Every socket joins its own rooms; clients never pick someone else's.
    socket.join(`user-${user.id}`);
    if (user.mechanicId) socket.join(`mechanic-${user.mechanicId}`);

    socket.on('error', (error) => {
      logger.error(`Socket error for ${socket.id}:`, error);
    });

    // Kept for existing clients; only the caller's own id is accepted.
    socket.on('join-user-room', (userId) => {
      if (!sameId(userId, user.id) && user.role !== 'admin') {
        logger.warn(`Socket ${socket.id} denied join-user-room ${userId}`);
        return socket.emit('socket-error', { event: 'join-user-room', message: 'Forbidden' });
      }
      socket.join(`user-${userId}`);
    });

    socket.on('join-mechanic-room', (mechanicId) => {
      if (!sameId(mechanicId, user.mechanicId) && user.role !== 'admin') {
        logger.warn(`Socket ${socket.id} denied join-mechanic-room ${mechanicId}`);
        return socket.emit('socket-error', { event: 'join-mechanic-room', message: 'Forbidden' });
      }
      socket.join(`mechanic-${mechanicId}`);
    });

    socket.on('join-service-room', async (serviceId) => {
      try {
        if (!serviceId) return;
        const service = await ServiceRequest.findById(serviceId).select('customer mechanic bids.mechanic');
        if (!service || !canAccessService(user, service)) {
          logger.warn(`Socket ${socket.id} denied join-service-room ${serviceId}`);
          return socket.emit('socket-error', { event: 'join-service-room', message: 'Forbidden' });
        }
        const id = String(service._id);
        socket.data.services.add(id);
        socket.join(`service-${id}`);
      } catch (error) {
        logger.error('Error joining service room:', error);
        socket.emit('socket-error', { event: 'join-service-room', message: 'Could not join service room' });
      }
    });

    const inService = (serviceId) => serviceId && socket.data.services.has(String(serviceId));

    // Only the assigned mechanic or an admin may push a status change.
    socket.on('service-status-update', async (data) => {
      try {
        const { serviceId, status } = data || {};
        if (!inService(serviceId) || !status) {
          return socket.emit('socket-error', { event: 'service-status-update', message: 'Forbidden' });
        }
        const service = await ServiceRequest.findById(serviceId).select('customer mechanic');
        if (!service) return;
        const isAssignedMechanic = sameId(service.mechanic, user.mechanicId);
        if (!isAssignedMechanic && user.role !== 'admin') {
          return socket.emit('socket-error', { event: 'service-status-update', message: 'Forbidden' });
        }

        io.to(`service-${serviceId}`).emit('service-updated', { serviceId, status, timestamp: new Date() });
        const notification = { serviceId, status, message: `Service status updated to: ${status}` };
        io.to(`user-${service.customer}`).emit('service-notification', notification);
        if (service.mechanic) io.to(`mechanic-${service.mechanic}`).emit('service-notification', notification);
      } catch (error) {
        logger.error('Error handling service-status-update:', error);
      }
    });

    // Sender identity comes from the token, never from the payload.
    socket.on('location-update', (data) => {
      const { location, serviceId } = data || {};
      if (!inService(serviceId) || !location) {
        return socket.emit('socket-error', { event: 'location-update', message: 'Forbidden' });
      }
      io.to(`service-${serviceId}`).emit('location-updated', {
        userId: user.id,
        mechanicId: user.mechanicId,
        location,
        timestamp: new Date()
      });
    });

    socket.on('chat-message', (data) => {
      const { serviceId, message } = data || {};
      if (!inService(serviceId) || !message) {
        return socket.emit('socket-error', { event: 'chat-message', message: 'Forbidden' });
      }
      const text = String(message).slice(0, 2000);
      io.to(`service-${serviceId}`).emit('new-message', {
        senderId: user.id,
        senderType: user.role,
        message: text,
        timestamp: new Date()
      });
      notifyChatRecipient(io, serviceId, user, text).catch(() => {});
    });

    socket.on('disconnect', (reason) => {
      logger.info(`User disconnected: ${socket.id}, reason: ${reason}`);
    });
  });
};

module.exports = { registerSocketHandlers, authenticateSocket, canAccessService };
