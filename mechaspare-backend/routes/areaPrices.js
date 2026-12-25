// routes/areaPrices.js — the lowest, fair and highest price for a job in an area.
const express = require('express');
const { body, query, param } = require('express-validator');
const { verifyToken, authorize } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');
const areaPrices = require('../services/areaPrices');
const { suggest, around } = require('../services/suggestedPrice');
const online = require('../utils/onlinePrices');
const KnownPrice = require('../models/KnownPrice');
const Settings = require('../models/Settings');

const router = express.Router();
const admin = [verifyToken, authorize('admin')];
const bargained = Object.keys(areaPrices.JOBS);

// @route   GET /api/area-prices/estimate?job=battery&lat=..&lng=..[&toLat=..&toLng=..&km=..][&at=<ISO time>]
// @access  Public: it is what the booking page shows
router.get('/estimate', [
  query('job').isString().isLength({ max: 20 }),
  query('lat').isFloat({ min: -90, max: 90 }).toFloat(), query('lng').isFloat({ min: -180, max: 180 }).toFloat(),
  query('toLat').optional().isFloat({ min: -90, max: 90 }).toFloat(), query('toLng').optional().isFloat({ min: -180, max: 180 }).toFloat(),
  query('km').optional().isFloat({ min: 0, max: 3000 }).toFloat(),
  query('at').optional().isISO8601(),
  query('vehicle').optional().isIn(['car', 'suv', 'van', 'truck', 'motorcycle', 'rickshaw'])
], validate, asyncHandler(async (req, res) => {
  const { job, at, vehicle } = req.query;
  const n = (k) => (req.query[k] === undefined ? undefined : Number(req.query[k]));
  const from = [n('lat'), n('lng')];
  const km = n('toLat') !== undefined && n('toLng') !== undefined ? areaPrices.towKm(from, [n('toLat'), n('toLng')], n('km')) : undefined;
  const [range, { limitPrices }, near] = await Promise.all([suggest({ job, at: from, when: at, km, vehicle }), Settings.current(), around(from)]);
  res.json({ range, limited: !!(range && limitPrices), mechanicsNearby: near.mechanics });
}));

const summary = async () => {
  const [model, settings, known] = await Promise.all([areaPrices.current(), Settings.current(), KnownPrice.find().sort({ createdAt: -1 }).limit(50).lean()]);
  return {
    jobs: bargained.map((id) => ({ id, label: areaPrices.JOBS[id].label })),
    cities: Object.entries(online.CITIES).map(([name, c]) => ({ name, coordinates: c.slice(0, 2) })),
    learnedFrom: model.learnedFrom, accuracy: model.accuracy, trainedAt: model.trainedAt,
    limitPrices: settings.limitPrices,
    known: known.map((k) => ({ _id: k._id, label: areaPrices.JOBS[k.job]?.label || k.job, price: k.price, km: k.km, place: k.place, createdAt: k.createdAt })),
    sources: { collected: online.COLLECTED, list: Object.values(online.SOURCES) }
  };
};

// @route   GET /api/area-prices
// @desc    What the model has learned, for the admin page
router.get('/', admin, asyncHandler(async (req, res) => res.json(await summary())));

// @route   GET /api/area-prices/table?lat=..&lng=..
// @desc    Every job's prices in one place (a tow of 10 km)
router.get('/table', admin, [query('lat').isFloat({ min: -90, max: 90 }), query('lng').isFloat({ min: -180, max: 180 })], validate, asyncHandler(async (req, res) => {
  const at = [Number(req.query.lat), Number(req.query.lng)];
  const rows = await Promise.all(bargained.map(async (id) => ({ id, label: areaPrices.JOBS[id].label, ...(await areaPrices.estimate({ job: id, at, km: 10 })) })));
  res.json({ rows });
}));

// @route   POST /api/area-prices/train
router.post('/train', admin, asyncHandler(async (req, res) => { await areaPrices.train(); res.json(await summary()); }));

// @route   POST /api/area-prices/known
// @desc    Add a price heard from a local mechanic, and learn from it straight away
router.post('/known', admin, [
  body('job').isIn(bargained).withMessage('Choose a job'),
  body('price').isInt({ min: 100, max: 500000 }).withMessage('Enter a price between PKR 100 and PKR 500,000').toInt(),
  body('km').if(body('job').equals('tow')).isFloat({ min: 1, max: 2000 }).withMessage('Enter how many kilometres the tow was').toFloat(),
  body('coordinates').isArray({ min: 2, max: 2 }).withMessage('Choose the area'),
  body('coordinates.0').isFloat({ min: -90, max: 90 }), body('coordinates.1').isFloat({ min: -180, max: 180 }),
  body('place').isString().trim().isLength({ min: 2, max: 200 }).withMessage('Choose the area')
], validate, asyncHandler(async (req, res) => {
  const { job, price, km, coordinates, place } = req.body;
  await KnownPrice.create({ job, price, km: job === 'tow' ? km : undefined, coordinates: coordinates.map(Number), place, addedBy: req.user._id });
  await areaPrices.train();
  res.status(201).json(await summary());
}));

router.delete('/known/:id', admin, [param('id').isMongoId()], validate, asyncHandler(async (req, res) => {
  await KnownPrice.deleteOne({ _id: req.params.id });
  await areaPrices.train();
  res.json(await summary());
}));

module.exports = router;
