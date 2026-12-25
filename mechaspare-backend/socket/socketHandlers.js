const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceRequest = require('../models/ServiceRequest');
const ChatMessage = require('../models/ChatMessage');
const { say, firstName } = require('../utils/messages');
const { isStale } = require('../middleware/auth');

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
    const user = await User.findById(decoded.userId).select('_id role isActive passwordChangedAt');
    if (!user || !user.isActive || isStale(decoded, user)) return next(new Error('Authentication failed'));

    let mechanicId = null;
    if (user.role === 'mechanic') {
      const mechanic = await Mechanic.findOne({ user: user._id }).select('_id');
      mechanicId = mechanic ? String(mechanic._id) : null;
    }

    socket.data.user = { id: String(user._id), role: user.role, mechanicId };
    // Service rooms this socket is allowed in. A socket that dropped for a moment
    // keeps the ones it was already in, so messages typed meanwhile still go out.
    socket.data.services = new Set([...socket.rooms].filter((r) => r.startsWith('service-')).map((r) => r.slice(8)));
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

// The two people who can chat on a job: not the other mechanics who made an offer.
const chatPartners = async (serviceId, user) => {
  const service = await ServiceRequest.findById(serviceId).select('customer mechanic').lean();
  if (!service?.mechanic) return null;
  const isCustomer = sameId(service.customer, user.id);
  if (!isCustomer && !(user.mechanicId && sameId(service.mechanic, user.mechanicId))) return null;
  return { service, isCustomer };
};

// Push the message to the other person, unless they have this job open right now.
const notifyChatRecipient = async (io, { service, isCustomer: fromCustomer }, sender, text) => {
  const serviceId = String(service._id);
  const recipientUserId = fromCustomer ? (await Mechanic.findById(service.mechanic).select('user').lean())?.user : service.customer;
  if (!recipientUserId) return;

  // If another copy of the server doesn't answer in time, notify anyway.
  const open = await io.in(`service-${serviceId}`).fetchSockets().catch(() => []);
  const watching = open.some((s) => sameId(s.data?.user?.id, recipientUserId));
  if (watching) return;

  const senderDoc = await User.findById(sender.id).select('name').lean();
  const push = require('../services/pushService');
  push.toUser(recipientUserId, {
    title: say('Message from {name}', { name: firstName(senderDoc?.name, fromCustomer ? 'your customer' : 'your mechanic') }),
    body: text.length > 140 ? `${text.slice(0, 137)}…` : text,
    url: fromCustomer ? `/mechanic/job/${serviceId}` : `/track/${serviceId}`,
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

    socket.on('chat-message', async (data) => {
      // At most 20 messages per 10 seconds per connection.
      const now = Date.now();
      socket.data.chatTimes = (socket.data.chatTimes || []).filter((t) => now - t < 10000);
      if (socket.data.chatTimes.length >= 20) {
        return socket.emit('socket-error', { event: 'chat-message', message: 'You’re sending messages too fast.' });
      }
      socket.data.chatTimes.push(now);
      const { serviceId, message, voice } = data || {};
      // A voice note must be an audio file uploaded through MechaSpare, at most 2 minutes.
      const voiceOk = voice && require('../services/storage').isOurPublicUrl(voice.url, 'voice')
        && Number(voice.duration) > 0 && Number(voice.duration) <= 120;
      if (!inService(serviceId) || (!message && !voiceOk)) {
        return socket.emit('socket-error', { event: 'chat-message', message: 'Forbidden' });
      }
      try {
        const partners = await chatPartners(serviceId, user);
        if (!partners) return socket.emit('socket-error', { event: 'chat-message', message: 'Forbidden' });
        const text = message ? String(message).slice(0, 2000) : '';
        const saved = await ChatMessage.create({
          service: serviceId, sender: user.id, senderType: user.role, message: text,
          ...(voiceOk ? { voice: { url: voice.url, duration: Math.round(Number(voice.duration)) } } : {})
        });
        io.to(`user-${partners.service.customer}`).to(`mechanic-${partners.service.mechanic}`).emit('new-message', saved.forChat());
        notifyChatRecipient(io, partners, user, text || `🎤 Voice message (${Math.round(Number(voice.duration))}s)`).catch(() => {});
      } catch (error) {
        logger.error(`Chat message not saved: ${error.message}`);
        socket.emit('socket-error', { event: 'chat-message', message: 'Could not send your message' });
      }
      return undefined;
    });

    // ---- In-app voice calls (WebRTC). The server only passes messages between
    // the customer and the assigned mechanic; the audio itself goes peer to peer.
    // The other person's private room, if this socket may call on this job.
    const callTarget = async (serviceId) => {
      if (!inService(serviceId)) return null;
      const svc = await ServiceRequest.findById(serviceId).select('customer mechanic status').lean();
      if (!svc || !['assigned', 'accepted', 'on_the_way', 'arrived', 'in_progress'].includes(svc.status)) return null;
      if (sameId(svc.customer, user.id)) return svc.mechanic ? `mechanic-${svc.mechanic}` : null;
      if (user.mechanicId && sameId(svc.mechanic, user.mechanicId)) return `user-${svc.customer}`;
      return null;
    };
    const relay = (event, outEvent, pick) => socket.on(event, async (data) => {
      try {
        const serviceId = data?.serviceId;
        const target = serviceId ? await callTarget(serviceId) : null;
        if (!target) {
          return socket.emit('socket-error', { event, message: 'You can only call the other person on your active job' });
        }
        // Only the other party (not other bidders in the job room) gets call messages.
        io.to(target).emit(outEvent, { serviceId, from: { id: user.id, role: user.role }, ...pick(data) });
        if (event === 'call:offer') {
          const svc = await ServiceRequest.findById(serviceId).select('customer mechanic').lean();
          const callerDoc = await User.findById(user.id).select('name').lean();
          const otherUser = sameId(svc.customer, user.id) ? (await Mechanic.findById(svc.mechanic).select('user').lean())?.user : svc.customer;
          require('../services/pushService').toUser(otherUser, {
            title: say('{name} is calling you', { name: firstName(callerDoc?.name, 'Someone') }),
            body: say('Open MechaSpare to answer.'),
            url: sameId(svc.customer, user.id) ? `/mechanic/job/${serviceId}` : `/track/${serviceId}`,
            tag: `call-${serviceId}`
          });
        }
      } catch (err) {
        logger.error(`Call relay failed: ${err.message}`);
      }
      return undefined;
    });
    const sdp = (d) => ({ sdp: { type: String(d.sdp?.type || ''), sdp: String(d.sdp?.sdp || '').slice(0, 20000) } });
    relay('call:offer', 'call:incoming', sdp);
    relay('call:answer', 'call:answered', sdp);
    relay('call:ice', 'call:ice', (d) => ({ candidate: d.candidate && typeof d.candidate === 'object' ? { candidate: String(d.candidate.candidate || '').slice(0, 1000), sdpMid: d.candidate.sdpMid ?? null, sdpMLineIndex: d.candidate.sdpMLineIndex ?? null } : null }));
    relay('call:end', 'call:ended', (d) => ({ reason: ['hangup', 'declined', 'busy', 'failed', 'timeout'].includes(d.reason) ? d.reason : 'hangup' }));

    socket.on('disconnect', (reason) => {
      logger.info(`User disconnected: ${socket.id}, reason: ${reason}`);
    });
  });
};

module.exports = { registerSocketHandlers, authenticateSocket, canAccessService };
