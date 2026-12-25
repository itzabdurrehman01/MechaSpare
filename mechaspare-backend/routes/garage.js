// routes/garage.js
// A customer's cars: every job and parts order in one history, plus reminders.

const express = require('express');
const { body, param } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const ServiceRequest = require('../models/ServiceRequest');
const Order = require('../models/Order');
const Reminder = require('../models/Reminder');
const CarMileage = require('../models/CarMileage');
const { dateForKm, kmPerDay, sendDue } = require('../utils/carReminders');

const router = express.Router();
router.use(verifyToken, authorize('customer'));

const carLabel = (v) => [v?.make, v?.model, v?.year].filter(Boolean).join(' ').trim();

const mileageView = (m) => {
  const last = m.readings[m.readings.length - 1];
  return { km: last.km, at: last.at, perMonth: Math.round(kmPerDay(m.readings) * 30) };
};

// @route   GET /api/garage
router.get('/', asyncHandler(async (req, res) => {
  const [jobs, orders, reminders, mileage] = await Promise.all([
    ServiceRequest.find({ customer: req.user._id, status: 'completed' })
      .select('vehicle issue pricing payment completionTime updatedAt createdAt mechanic rating')
      .populate({ path: 'mechanic', select: 'user', populate: { path: 'user', select: 'name' } })
      .sort({ createdAt: -1 }).lean(),
    Order.find({ user: req.user._id, orderStatus: { $ne: 'cancelled' } }).select('items total orderStatus createdAt').sort({ createdAt: -1 }).lean(),
    Reminder.find({ user: req.user._id }).sort({ dueDate: 1 }).lean(),
    CarMileage.find({ user: req.user._id }).lean()
  ]);

  const cars = new Map();
  const carFor = (label) => {
    if (!cars.has(label)) cars.set(label, { vehicle: label, jobs: [], spent: 0, lastService: null });
    return cars.get(label);
  };
  jobs.forEach((j) => {
    const car = carFor(carLabel(j.vehicle) || 'Your car');
    const price = j.payment?.amount ?? j.pricing?.finalPrice ?? 0;
    const at = j.completionTime || j.updatedAt || j.createdAt;
    car.jobs.push({ _id: j._id, issue: j.issue, price, at, mechanic: j.mechanic?.user?.name, rating: j.rating?.customerRating });
    car.spent += price;
    if (!car.lastService || at > car.lastService) car.lastService = at;
  });
  reminders.forEach((r) => carFor(r.vehicle));
  mileage.forEach((m) => { carFor(m.vehicle).mileage = mileageView(m); });

  res.json({
    cars: [...cars.values()].map((c) => ({ ...c, reminders: reminders.filter((r) => r.vehicle === c.vehicle) })),
    parts: orders.map((o) => ({ _id: o._id, at: o.createdAt, total: o.total, status: o.orderStatus, items: o.items.map((i) => ({ name: i.name, quantity: i.quantity })) }))
  });
}));

// @route   PUT /api/garage/mileage  { vehicle, km }
// @desc    What the odometer says today; moves the kilometre reminders to match
router.put('/mileage', [
  body('vehicle').trim().isLength({ min: 2, max: 60 }),
  body('km').isInt({ min: 0, max: 2_000_000 }).withMessage('Enter the kilometres on your car’s meter').toInt()
], validate, asyncHandler(async (req, res) => {
  const { vehicle, km } = req.body;
  const mine = { user: req.user._id, vehicle };
  if (!await CarMileage.exists(mine) && await CarMileage.countDocuments({ user: req.user._id }) >= 20) return res.status(400).json({ message: 'You can keep up to 20 cars' });
  const old = (await CarMileage.findOne(mine).lean())?.readings || [];
  // A lower number means an earlier reading was typed wrong, so those are dropped.
  const readings = [...old.filter((r) => r.km <= km), { km, at: new Date() }].slice(-24);
  await CarMileage.updateOne(mine, { $set: { readings } }, { upsert: true });
  const waiting = await Reminder.find({ ...mine, dueKm: { $gt: 0 }, sentAt: null });
  await Promise.all(waiting.map((r) => { r.dueDate = dateForKm(readings, r.dueKm); return r.save(); }));
  if (waiting.some((r) => r.dueDate <= new Date())) await sendDue();
  const reminders = await Reminder.find(mine).sort({ dueDate: 1 }).lean();
  res.json({ mileage: mileageView({ readings }), reminders });
}));

// @route   POST /api/garage/reminders  { vehicle, title, dueDate } or { vehicle, title, dueKm }
router.post('/reminders', [
  body('vehicle').trim().isLength({ min: 2, max: 60 }),
  body('title').trim().isLength({ min: 2, max: 80 }).withMessage('Say what to remind you about'),
  body('dueKm').optional().isInt({ min: 1, max: 2_000_000 }).withMessage('Enter the kilometres it’s due at').toInt(),
  body('dueDate').if((v, { req }) => req.body.dueKm === undefined).isISO8601().custom((v) => {
    const t = new Date(v).getTime();
    if (t < Date.now() - 60_000) throw new Error('Pick a date in the future');
    if (t > Date.now() + 2 * 365 * 24 * 3600_000) throw new Error('Pick a date within two years');
    return true;
  })
], validate, asyncHandler(async (req, res) => {
  const count = await Reminder.countDocuments({ user: req.user._id, sentAt: null });
  if (count >= 30) return res.status(400).json({ message: 'You have 30 reminders already. Remove some first.' });
  const { vehicle, title, dueKm } = req.body;
  let dueDate = new Date(req.body.dueDate);
  if (dueKm !== undefined) {
    const car = await CarMileage.findOne({ user: req.user._id, vehicle }).lean();
    if (!car) return res.status(400).json({ message: 'First enter the kilometres your car has now' });
    const now = car.readings[car.readings.length - 1].km;
    if (dueKm <= now) return res.status(400).json({ message: `Your car is already at ${now.toLocaleString('en-US')} km. Enter a higher number.` });
    dueDate = dateForKm(car.readings, dueKm);
  }
  const r = await Reminder.create({ user: req.user._id, vehicle, title, dueKm, dueDate });
  res.status(201).json({ reminder: r });
}));

// @route   DELETE /api/garage/reminders/:id
router.delete('/reminders/:id', [param('id').isMongoId()], validate, asyncHandler(async (req, res) => {
  await Reminder.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ message: 'Reminder removed' });
}));

module.exports = router;
