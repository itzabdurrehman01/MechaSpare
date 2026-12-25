// routes/safety.js
// The emergency button: alerts our team, and remembers who the person wants to message.
const express = require('express');
const { body, param } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const SafetyAlert = require('../models/SafetyAlert');
const ServiceRequest = require('../models/ServiceRequest');
const Mechanic = require('../models/Mechanic');
const User = require('../models/User');
const { ACTIVE_STATUSES } = require('../utils/jobDispatch');
const { notifyAdmins } = require('../utils/notifyAdmins');

const router = express.Router();
const TELL_AGAIN = 5 * 60_000; // pressing again tells admins again, but not more often than this
const JUST_ENDED = 24 * 3600_000;

const people = (q) => q.populate('customer', 'name phone').populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name phone' } });
const person = (u) => (u ? { name: u.name, phone: u.phone } : null);

// @route   POST /api/safety/alerts  { job, coordinates? }   either person on the job
router.post('/alerts', verifyToken, authorize('customer', 'mechanic'), [
  body('job').isMongoId(),
  body('coordinates').optional().isArray({ min: 2, max: 2 }),
  body('coordinates.0').if(body('coordinates').exists()).isFloat({ min: -90, max: 90 }),
  body('coordinates.1').if(body('coordinates').exists()).isFloat({ min: -180, max: 180 })
], validate, asyncHandler(async (req, res) => {
  const { role } = req.user;
  const mine = role === 'mechanic' ? { mechanic: (await Mechanic.findOne({ user: req.user._id }).select('_id'))?._id || null } : { customer: req.user._id };
  const job = mine.mechanic === null ? null : await people(ServiceRequest.findOne({
    _id: req.body.job, ...mine,
    $or: [{ status: { $in: ACTIVE_STATUSES } }, { status: { $in: ['completed', 'cancelled'] }, updatedAt: { $gt: new Date(Date.now() - JUST_ENDED) } }]
  }));
  if (!job) return res.status(404).json({ message: 'Job not found' });

  const at = req.body.coordinates?.map(Number);
  const open = { job: job._id, user: req.user._id, status: 'open' };
  const save = () => SafetyAlert.findOneAndUpdate(open, { $set: at ? { coordinates: at } : {}, $setOnInsert: { role } }, { upsert: true, returnDocument: 'after' });
  const alert = await save().catch((err) => { if (err.code !== 11000) throw err; return save(); }); // two taps at once
  const now = new Date();
  const tell = await SafetyAlert.updateOne({ _id: alert._id, $or: [{ toldAdminsAt: null }, { toldAdminsAt: { $lt: new Date(now - TELL_AGAIN) } }] }, { $set: { toldAdminsAt: now } });
  if (tell.modifiedCount) {
    const me = person(await User.findById(req.user._id).select('name phone').lean());
    const other = role === 'mechanic' ? person(job.customer) : person(job.mechanic?.user);
    const where = at || job.location.coordinates;
    notifyAdmins({
      title: `Emergency: ${me.name} needs help`, body: `Call ${me.phone || 'them'} now. ${job.location.address || ''}`.trim(), url: '/admin/problems', tag: `sos-${alert._id}`, button: 'Open the alert',
      lines: [
        `${me.name} (${role === 'mechanic' ? 'mechanic' : 'customer'}) pressed the emergency button. Their number: ${me.phone || 'not given'}.`,
        `The other person: ${other ? `${other.name}, ${other.phone || 'no number'}` : 'not known'}.`,
        `Job: ${job.issue}. ${at ? 'Their position' : 'The job’s place'}: https://www.google.com/maps?q=${where.join(',')}`
      ]
    }).catch(() => {});
  }
  return res.status(201).json({ alert: { _id: alert._id, status: alert.status, createdAt: alert.createdAt } });
}));

// @route   GET /api/safety/alerts   admin: open ones
router.get('/alerts', verifyToken, authorize('admin'), asyncHandler(async (req, res) => {
  const alerts = await SafetyAlert.find({ status: 'open' }).sort({ createdAt: -1 }).limit(100).populate('user', 'name phone').populate({
    path: 'job', select: 'issue status location customer mechanic', populate: [{ path: 'customer', select: 'name phone' }, { path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name phone' } }]
  }).lean();
  res.json({ alerts: alerts.map((a) => ({
    _id: a._id, role: a.role, at: a.createdAt, person: person(a.user), other: person(a.role === 'mechanic' ? a.job?.customer : a.job?.mechanic?.user),
    issue: a.job?.issue, status: a.job?.status, address: a.job?.location?.address, coordinates: a.coordinates || a.job?.location?.coordinates, live: !!a.coordinates
  })) });
}));

// @route   PUT /api/safety/alerts/:id/close  { note? }   admin
router.put('/alerts/:id/close', verifyToken, authorize('admin'), [param('id').isMongoId(), body('note').optional().isString().trim().isLength({ max: 500 })], validate, asyncHandler(async (req, res) => {
  const done = await SafetyAlert.updateOne({ _id: req.params.id, status: 'open' }, { $set: { status: 'closed', closedBy: req.user._id, closedAt: new Date(), note: req.body.note } });
  if (!done.modifiedCount) return res.status(404).json({ message: 'This alert was already handled' });
  return res.json({ message: 'Marked as handled' });
}));

const CONTACTS_MAX = 5;
const PHONE_OK = /^(\+92|0)3\d{9}$/;
const tidy = (phone) => String(phone).replace(/[\s-]/g, '').replace(/^0/, '+92');
/** Everyone to message in an emergency; accounts from before had one person. */
const contactsOf = async (userId) => {
  const u = await User.findById(userId).select('trustedContacts emergencyContact').lean();
  if (u?.trustedContacts) return u.trustedContacts.map(({ name, phone }) => ({ name, phone }));
  return u?.emergencyContact?.phone ? [{ name: u.emergencyContact.name || '', phone: u.emergencyContact.phone }] : [];
};

// @route   GET /api/safety/contacts   up to 5 people this account trusts
router.get('/contacts', verifyToken, asyncHandler(async (req, res) => res.json({ contacts: await contactsOf(req.user._id), most: CONTACTS_MAX })));

// @route   PUT /api/safety/contacts  { contacts: [{ name, phone }] }   the whole list
router.put('/contacts', verifyToken, [
  body('contacts').isArray({ max: CONTACTS_MAX }).withMessage(`You can save up to ${CONTACTS_MAX} people`),
  body('contacts.*.name').isString().trim().isLength({ min: 1, max: 60 }).withMessage('Write their name'),
  body('contacts.*.phone').isString().custom((v) => PHONE_OK.test(v.replace(/[\s-]/g, ''))).withMessage('Enter a mobile number such as 0300 1234567')
], validate, asyncHandler(async (req, res) => {
  const contacts = [...new Map(req.body.contacts.map((c) => [tidy(c.phone), { name: c.name, phone: tidy(c.phone) }])).values()];
  // Older apps still read the single one.
  await User.updateOne({ _id: req.user._id }, contacts.length ? { $set: { trustedContacts: contacts, emergencyContact: contacts[0] } } : { $set: { trustedContacts: [] }, $unset: { emergencyContact: 1 } });
  res.json({ contacts, most: CONTACTS_MAX });
}));

// @route   GET /api/safety/contact   the person this account wants to message in an emergency
router.get('/contact', verifyToken, asyncHandler(async (req, res) => {
  const { name = '', phone = '' } = (await User.findById(req.user._id).select('emergencyContact').lean())?.emergencyContact || {};
  res.json({ contact: phone ? { name, phone } : null });
}));

// @route   PUT /api/safety/contact  { name, phone }   an empty phone removes it
router.put('/contact', verifyToken, [
  body('name').isString().trim().isLength({ max: 60 }),
  body('phone').isString().trim().custom((v) => v === '' || /^(\+92|0)3\d{9}$/.test(v.replace(/[\s-]/g, ''))).withMessage('Enter a mobile number such as 0300 1234567')
], validate, asyncHandler(async (req, res) => {
  const phone = req.body.phone.replace(/[\s-]/g, '').replace(/^0/, '+92');
  await User.updateOne({ _id: req.user._id }, phone
    ? { $set: { emergencyContact: { name: req.body.name, phone }, trustedContacts: [{ name: req.body.name, phone }, ...(await contactsOf(req.user._id)).slice(1).filter((c) => c.phone !== phone)] } }
    : { $unset: { emergencyContact: 1 }, $set: { trustedContacts: (await contactsOf(req.user._id)).slice(1) } });
  res.json({ contact: phone ? { name: req.body.name, phone } : null });
}));

module.exports = router;
