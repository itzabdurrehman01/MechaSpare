// routes/mechanicDocs.js
// Mechanic ID documents (CNIC, licence, work demo, workshop photo): uploaded privately,
// seen only by the mechanic and admins, approved or rejected by an admin.

const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const storage = require('../services/storage');

const router = express.Router();
const TYPES = ['cnic_front', 'cnic_back', 'license', 'work_demo', 'workshop'];
const { say } = require('../utils/messages');

const LABELS = { cnic_front: say('CNIC (front)'), cnic_back: say('CNIC (back)'), license: say('Driving or trade licence'), work_demo: say('Work demo'), workshop: say('Workshop or tools photo') };
const REQUIRED = ['cnic_front', 'cnic_back', 'license', 'work_demo'];
const IS_VIDEO = /\.(mp4|mov|webm)$/;

const view = (docs = []) => TYPES.map((type) => {
  const d = docs.find((x) => x.type === type);
  return { type, required: REQUIRED.includes(type), ...(d ? { _id: d._id, status: d.status, note: d.note, uploadedAt: d.uploadedAt, key: d.key } : { status: 'missing' }) };
});

// @route   GET /api/mechanic-docs/mine
router.get('/mine', verifyToken, authorize('mechanic', 'customer'), asyncHandler(async (req, res) => {
  const m = await Mechanic.findOne({ user: req.user._id }).select('idDocuments verificationStatus').lean();
  if (!m) return res.status(404).json({ message: 'Mechanic profile not found' });
  res.json({ documents: view(m.idDocuments), verificationStatus: m.verificationStatus });
}));

// @route   PUT /api/mechanic-docs/mine/:type  { key }  (key from POST /api/uploads/mechanic-document)
router.put('/mine/:type', verifyToken, authorize('mechanic', 'customer'), [
  param('type').isIn(TYPES),
  body('key').isString().matches(/^private\/documents\/[\w.-]+$/)
], validate, asyncHandler(async (req, res) => {
  const key = req.body.key;
  if (!key.startsWith(`private/documents/${req.user._id}-`)) return res.status(403).json({ message: 'Upload the file from your own account' });
  if (req.params.type !== 'work_demo' && IS_VIDEO.test(key)) return res.status(400).json({ message: 'Upload a photo or PDF for this one. Videos are only for your work demo.' });
  const m = await Mechanic.findOne({ user: req.user._id });
  if (!m) return res.status(404).json({ message: 'Save your details first, then add your documents.' });
  const old = m.idDocuments.find((d) => d.type === req.params.type);
  // A checked document can't be swapped for another one afterwards.
  if (old?.status === 'approved') return res.status(409).json({ message: 'This document is already approved. Contact support to change it.' });
  if (old) {
    storage.remove(old.key);
    m.idDocuments.pull(old._id);
  }
  m.idDocuments.push({ type: req.params.type, key, status: 'pending' });
  await m.save();
  res.json({ documents: view(m.idDocuments) });
}));

// @route   GET /api/mechanic-docs/file?key=...   the owner mechanic or an admin
router.get('/file', verifyToken, [query('key').isString().matches(/^private\/documents\/[\w.-]+$/)], validate, asyncHandler(async (req, res) => {
  const key = req.query.key;
  if (req.user.role !== 'admin' && !key.startsWith(`private/documents/${req.user._id}-`)) {
    return res.status(403).json({ message: 'Not allowed' });
  }
  const file = await storage.read(key);
  if (!file) return res.status(404).json({ message: 'File not found' });
  res.set({ 'Content-Type': file.contentType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' });
  file.stream.pipe(res);
}));

// @route   GET /api/mechanic-docs/review/:mechanicId   admin
router.get('/review/:mechanicId', verifyToken, authorize('admin'), [param('mechanicId').isMongoId()], validate, asyncHandler(async (req, res) => {
  const m = await Mechanic.findById(req.params.mechanicId).select('idDocuments verificationStatus').lean();
  if (!m) return res.status(404).json({ message: 'Mechanic not found' });
  res.json({ documents: view(m.idDocuments), verificationStatus: m.verificationStatus });
}));

// @route   PUT /api/mechanic-docs/review/:mechanicId/:docId  { status, note }   admin
router.put('/review/:mechanicId/:docId', verifyToken, authorize('admin'), [
  param('mechanicId').isMongoId(), param('docId').isMongoId(),
  body('status').isIn(['approved', 'rejected']),
  body('note').optional().trim().isLength({ max: 200 })
], validate, asyncHandler(async (req, res) => {
  const m = await Mechanic.findById(req.params.mechanicId);
  const doc = m?.idDocuments.id(req.params.docId);
  if (!doc) return res.status(404).json({ message: 'Document not found' });
  doc.status = req.body.status;
  doc.note = req.body.status === 'rejected' ? (req.body.note || 'Please upload a clearer copy') : undefined;
  doc.reviewedAt = new Date();
  await m.save();
  if (req.body.status === 'rejected') {
    require('../services/pushService').toUser(m.user, {
      title: say('A document needs another look'),
      body: say('{label}: {notes}', { label: LABELS[doc.type], notes: req.body.note || say('Please upload a clearer copy') }),
      url: m.verificationStatus === 'approved' ? '/mechanic/onboarding' : '/become-a-mechanic',
      tag: `doc-${doc._id}`
    });
  }
  res.json({ documents: view(m.idDocuments) });
}));

module.exports = { router, REQUIRED, view };
