// routes/mechanicApplication.js
// A signed-in customer applies to become a mechanic: details, documents and a work demo, then send.
// The account stays a customer until an admin approves it (PUT /api/admin/mechanics/:id/verify).

const express = require('express');
const { body } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { requirePhoneVerified } = require('../middleware/requirePhone');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const Mechanic = require('../models/Mechanic');
const { REQUIRED, view } = require('./mechanicDocs');
const { docsRequired: selfieNeeded } = require('../utils/selfie');
const { notifyAdmins } = require('../utils/notifyAdmins');

const router = express.Router();
const SPECIALTIES = Mechanic.schema.path('specialties').options.type[0].enum;
const FIELDS = '+cnicNumber licenseNumber specialties experience minPrice workSummary idDocuments verificationStatus rejectionReason submittedAt +selfies';

const show = (m) => ({
  status: m ? m.verificationStatus : 'none',
  reason: m?.verificationStatus === 'rejected' ? m.rejectionReason : undefined,
  submittedAt: m?.submittedAt,
  details: m ? {
    // Accounts from before applications existed have a made-up placeholder here.
    licenseNumber: /^PENDING-/.test(m.licenseNumber) ? '' : m.licenseNumber,
    cnicNumber: m.cnicNumber || '',
    specialties: m.specialties,
    experience: m.experience,
    minPrice: m.minPrice,
    workSummary: m.workSummary || ''
  } : null,
  documents: view(m?.idDocuments),
  selfie: m?.selfies?.length ? { status: m.selfies.at(-1).status, note: m.selfies.at(-1).note } : { status: 'none' }
});

const mine = (req) => Mechanic.findOne({ user: req.user._id }).select(FIELDS);

const detailRules = [
  body('cnicNumber').customSanitizer((v) => String(v ?? '').replace(/[\s-]/g, ''))
    .matches(/^[1-9]\d{12}$/).withMessage('Enter your 13-digit CNIC number'),
  body('licenseNumber').isString().bail().trim().toUpperCase()
    .matches(/^[A-Z0-9][A-Z0-9 /-]{4,19}$/).withMessage('Enter the licence number as printed, 5 to 20 letters and numbers')
    .custom((v) => !v.startsWith('PENDING')).withMessage('Enter the number printed on your licence'),
  body('specialties').isArray({ min: 1, max: SPECIALTIES.length }).withMessage('Choose at least one thing you repair'),
  body('specialties.*').isIn(SPECIALTIES).withMessage(`Choose from: ${SPECIALTIES.join(', ')}`),
  body('experience').isInt({ min: 0, max: 50 }).withMessage('Years of experience must be between 0 and 50').toInt(),
  body('minPrice').isInt({ min: 100, max: 100000 }).withMessage('Your lowest price must be between PKR 100 and PKR 100,000').toInt(),
  body('workSummary').isString().bail().trim().isLength({ min: 20, max: 500 }).withMessage('Describe a repair you’ve done, in 20 to 500 characters')
];

// @route   GET /api/mechanic-application
router.get('/', verifyToken, asyncHandler(async (req, res) => {
  res.json(show(await mine(req)));
}));

// @route   PUT /api/mechanic-application   save the details (before sending, or after being turned down)
router.put('/', verifyToken, authorize('customer'), requirePhoneVerified, detailRules, validate, asyncHandler(async (req, res) => {
  const { cnicNumber, licenseNumber, specialties, experience, minPrice, workSummary } = req.body;
  const taken = await Mechanic.findOne({ user: { $ne: req.user._id }, $or: [{ cnicNumber }, { licenseNumber }] }).select('+cnicNumber licenseNumber').lean();
  const clash = (what) => res.status(400).json({ message: `Another application already uses this ${what}. Contact support if it’s yours.` });
  if (taken) return clash(taken.cnicNumber === cnicNumber ? 'CNIC number' : 'licence number');

  const m = (await mine(req)) || new Mechanic({ user: req.user._id, verificationStatus: 'draft', hourlyRate: 0, availability: { isAvailable: false } });
  if (['pending', 'approved'].includes(m.verificationStatus)) return res.status(409).json({ message: 'Your application is already with our team.' });
  Object.assign(m, { cnicNumber, licenseNumber, specialties: [...new Set(specialties)], experience, minPrice, workSummary });
  try {
    await m.save();
  } catch (err) {
    if (err.code !== 11000) throw err;
    if (err.keyPattern?.user) return res.status(409).json({ message: 'Your details are already being saved. Try again.' });
    return clash(err.keyPattern?.cnicNumber ? 'CNIC number' : 'licence number');
  }
  res.json(show(m));
}));

// @route   POST /api/mechanic-application/submit   send it to the team
router.post('/submit', verifyToken, authorize('customer'), requirePhoneVerified, asyncHandler(async (req, res) => {
  const m = await mine(req);
  if (!m || !m.cnicNumber || /^PENDING-/.test(m.licenseNumber)) return res.status(400).json({ message: 'Fill in your details first.' });
  if (['pending', 'approved'].includes(m.verificationStatus)) return res.status(409).json({ message: 'Your application is already with our team.' });
  // Older applications were saved before we asked about their work.
  if (!m.workSummary) return res.status(400).json({ message: 'Describe a repair you’ve done, then save your details.' });
  const ready = REQUIRED.every((t) => m.idDocuments.some((d) => d.type === t && d.status !== 'rejected'));
  if (!ready) return res.status(400).json({ message: 'Upload clear copies of your CNIC (front and back), your licence and your work demo first.' });
  if (selfieNeeded() && (!m.selfies.length || m.selfies.at(-1).status === 'rejected')) return res.status(400).json({ message: 'Take your selfie first, so we can compare it with your CNIC.' });
  m.verificationStatus = 'pending';
  m.rejectionReason = undefined;
  m.submittedAt = new Date();
  await m.save();
  // Not awaited: a slow email service shouldn't hold up the applicant.
  notifyAdmins({
    title: 'A mechanic has applied',
    body: `${req.user.name} is waiting for you to check their documents and work demo.`,
    url: '/admin/mechanics',
    tag: `application-${m._id}`,
    button: 'Check the application'
  }).catch((err) => console.error(`Could not tell the admins about an application: ${err.message}`));
  res.json(show(m));
}));

module.exports = router;
