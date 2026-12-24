const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, authorize, optionalAuth } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Ticket = require('../models/Ticket');

const router = express.Router();

const CATEGORIES = ['technical', 'billing', 'service', 'general', 'complaint', 'suggestion'];

// @route   POST /api/support/tickets
// @desc    Send a message to support (signed in, or a guest with name + email)
// @access  Public
router.post('/tickets', [
  body('subject').trim().isLength({ min: 3, max: 200 }).withMessage('Add a short subject (3–200 characters)'),
  body('message').trim().isLength({ min: 10, max: 2000 }).withMessage('Tell us a bit more (at least 10 characters)'),
  body('category').optional().isIn(CATEGORIES),
  body('name').optional().trim().isLength({ max: 100 }),
  body('email').optional().trim().isEmail().withMessage('Enter a valid email address')
], validate, optionalAuth, asyncHandler(async (req, res) => {
  if (!req.user && (!req.body.name || !req.body.email)) {
    return res.status(400).json({ message: 'Please add your name and email so we can reply.' });
  }

  const ticket = await Ticket.create({
    user: req.user ? req.user._id : undefined,
    contact: req.user ? undefined : { name: req.body.name, email: req.body.email },
    category: req.body.category || 'general',
    priority: req.body.category === 'complaint' ? 'high' : 'medium',
    subject: req.body.subject,
    description: req.body.message
  });

  res.status(201).json({
    message: 'Message received',
    ticket: { _id: ticket._id, ticketNumber: ticket.ticketNumber, status: ticket.status, createdAt: ticket.createdAt }
  });
}));

// @route   GET /api/support/tickets/mine
// @desc    The signed-in user's tickets
// @access  Private
router.get('/tickets/mine', verifyToken, asyncHandler(async (req, res) => {
  const tickets = await Ticket.find({ user: req.user._id })
    .select('ticketNumber subject category status createdAt resolution')
    .sort({ createdAt: -1 })
    .limit(50);
  res.json({ tickets });
}));

// @route   GET /api/support/tickets
// @desc    All tickets for the admin inbox
// @access  Private (Admin)
router.get('/tickets', verifyToken, authorize('admin'), [
  query('status').optional().isIn(['open', 'in_progress', 'pending_customer', 'pending_support', 'resolved', 'closed'])
], validate, asyncHandler(async (req, res) => {
  const filter = req.query.status ? { status: req.query.status } : {};
  const tickets = await Ticket.find(filter)
    .populate('user', 'name email role')
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ tickets });
}));

// @route   PUT /api/support/tickets/:id/status
// @desc    Admin moves a ticket along
// @access  Private (Admin)
router.put('/tickets/:id/status', verifyToken, authorize('admin'), [
  param('id').isMongoId(),
  body('status').isIn(['open', 'in_progress', 'resolved', 'closed']),
  body('resolution').optional().trim().isLength({ max: 1000 })
], validate, asyncHandler(async (req, res) => {
  const update = { status: req.body.status };
  if (req.body.resolution) update.resolution = req.body.resolution;
  if (req.body.status === 'resolved') update.resolvedAt = new Date();
  if (req.body.status === 'closed') update.closedAt = new Date();
  const ticket = await Ticket.findByIdAndUpdate(req.params.id, update, { returnDocument: 'after' });
  if (!ticket) return res.status(404).json({ message: 'Ticket not found' });
  res.json({ ticket });
}));

module.exports = router;
