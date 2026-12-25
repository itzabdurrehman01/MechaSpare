// routes/mechanicDocs.js
// Mechanic ID documents (CNIC, licence, work demo, workshop photo): uploaded privately,
// seen only by the mechanic and admins, approved or rejected by an admin.

const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const storage = require('../services/storage');
const selfie = require('../utils/selfie');

const router = express.Router();
const TYPES = ['cnic_front', 'cnic_back', 'license', 'work_demo', 'workshop', 'experience'];
const { say } = require('../utils/messages');

const LABELS = { cnic_front: say('CNIC (front)'), cnic_back: say('CNIC (back)'), license: say('Driving or trade licence'), work_demo: say('Work demo'), workshop: say('Workshop or tools photo'), experience: say('Certificate or proof of experience') };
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

// ---- Selfies (utils/selfie.js) ----
const selfieView = async (m) => ({ ...(await selfie.stateOf(m)), latest: m.selfies?.at(-1)?.key });

// @route   GET /api/mechanic-docs/selfie   the person's own
router.get('/selfie', verifyToken, authorize('mechanic', 'customer'), asyncHandler(async (req, res) => {
  const m = await Mechanic.findOne({ user: req.user._id }).select('+selfies');
  if (!m) return res.json({ status: 'none', dueAt: null, blocked: null });
  return res.json(await selfieView(m));
}));

// @route   POST /api/mechanic-docs/selfie/prompt   what to do in the photo, chosen now
router.post('/selfie/prompt', verifyToken, authorize('mechanic', 'customer'), asyncHandler(async (req, res) => {
  const m = await Mechanic.findOne({ user: req.user._id }).select('_id');
  if (!m) return res.status(404).json({ message: 'Save your details first, then take your selfie.' });
  return res.json({ prompt: await selfie.newPrompt(m._id), minutes: selfie.PROMPT_LASTS / 60_000 });
}));

// @route   POST /api/mechanic-docs/selfie  { key }  (key from POST /api/uploads/selfie)
router.post('/selfie', verifyToken, authorize('mechanic', 'customer'), [body('key').isString().matches(/^private\/documents\/[\w.-]+$/)], validate, asyncHandler(async (req, res) => {
  const { key } = req.body;
  if (!key.startsWith(`private/documents/${req.user._id}-`) || IS_VIDEO.test(key) || key.endsWith('.pdf')) return res.status(403).json({ message: 'Take the photo from your own account' });
  const m = await Mechanic.findOne({ user: req.user._id }).select('+selfies +selfiePrompt.text +selfiePrompt.at');
  if (!m) return res.status(404).json({ message: 'Save your details first, then take your selfie.' });
  const { text, at } = m.selfiePrompt || {};
  if (!text || Date.now() - at > selfie.PROMPT_LASTS) return res.status(400).json({ message: 'That took too long. Start again to get a new instruction.' });
  // One waiting at a time; old ones are kept for a while so an admin can compare.
  const waiting = m.selfies.filter((s) => s.status === 'pending');
  waiting.forEach((s) => { storage.remove(s.key); m.selfies.pull(s._id); });
  m.selfies.push({ key, prompt: text });
  while (m.selfies.length > selfie.KEEP) { storage.remove(m.selfies[0].key); m.selfies.shift(); }
  m.selfiePrompt = { text: undefined, at: undefined };
  await m.save();
  if (m.verificationStatus === 'approved') {
    require('../utils/notifyAdmins').notifyAdmins({ title: 'A selfie to check', body: `${req.user.name} sent their selfie check.`, url: '/admin/mechanics', tag: `selfie-${m._id}`, button: 'Compare the photos' }).catch(() => {});
  }
  return res.status(201).json(await selfieView(m));
}));

// @route   GET /api/mechanic-docs/selfies   admin: approved mechanics whose newest selfie needs checking
router.get('/selfies', verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const list = await Mechanic.find({ verificationStatus: 'approved', 'selfies.status': 'pending' }).select('user +selfies idDocuments').populate('user', 'name').limit(100).lean();
  res.json({ selfies: list.map((m) => {
    const s = m.selfies.findLast((x) => x.status === 'pending');
    return { mechanic: m._id, name: m.user?.name, _id: s._id, key: s.key, prompt: s.prompt, takenAt: s.takenAt, cnic: m.idDocuments.find((d) => d.type === 'cnic_front')?.key, before: m.selfies.findLast((x) => x.status === 'approved')?.key };
  }) });
}));

// @route   GET /api/mechanic-docs/selfies/:mechanicId   admin: the newest one of an applicant
router.get('/selfies/:mechanicId', verifyToken, authorize('admin'), [param('mechanicId').isMongoId()], validate, asyncHandler(async (req, res) => {
  const m = await Mechanic.findById(req.params.mechanicId).select('+selfies').lean();
  const s = m?.selfies?.at(-1);
  res.json({ selfie: s ? { _id: s._id, key: s.key, prompt: s.prompt, status: s.status, note: s.note, takenAt: s.takenAt } : null });
}));

// @route   PUT /api/mechanic-docs/selfies/:mechanicId/:selfieId  { status, note }   admin
router.put('/selfies/:mechanicId/:selfieId', verifyToken, authorize('admin'), [
  param('mechanicId').isMongoId(), param('selfieId').isMongoId(), body('status').isIn(['approved', 'rejected']), body('note').optional().trim().isLength({ max: 200 })
], validate, asyncHandler(async (req, res) => {
  const { status } = req.body;
  const note = status === 'rejected' ? req.body.note || 'Your face doesn’t match your CNIC clearly' : undefined;
  const m = await Mechanic.findOneAndUpdate(
    { _id: req.params.mechanicId, selfies: { $elemMatch: { _id: req.params.selfieId, status: { $ne: status } } } },
    { $set: { 'selfies.$.status': status, 'selfies.$.note': note, 'selfies.$.reviewedAt': new Date(), ...(status === 'rejected' ? { 'availability.isAvailable': false } : {}) } },
    { returnDocument: 'after' }
  ).select('+selfies');
  if (!m) return res.status(404).json({ message: 'This selfie was already checked' });
  if (status === 'rejected') {
    await require('../utils/offers').withdrawOffers(req.app.get('io'), m._id);
    require('../services/pushService').toUser(m.user, {
      title: say('Take your selfie again'), body: say('{label}: {notes}', { label: say('Selfie check'), notes: req.body.note || say('Your face doesn’t match your CNIC clearly') }),
      url: m.verificationStatus === 'approved' ? '/mechanic/profile' : '/become-a-mechanic', tag: 'selfie'
    });
  }
  const s = m.selfies.id(req.params.selfieId);
  return res.json({ selfie: { _id: s._id, key: s.key, prompt: s.prompt, status: s.status, note: s.note, takenAt: s.takenAt } });
}));

module.exports = { router, REQUIRED, view };
