const express = require('express');
const { body, query } = require('express-validator');
const { verifyToken, optionalAuth } = require('../middleware/auth');
const { validate, asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Location validation
const locationValidation = [
  body('coordinates')
    .isArray({ min: 2, max: 2 })
    .withMessage('Coordinates must be an array of 2 numbers [lat, lng]'),
  body('coordinates.*')
    .isNumeric()
    .withMessage('Coordinates must be numbers'),
  body('address')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Address cannot exceed 200 characters')
];

const geo = require('../utils/geoProviders');

// @route   GET /api/locations/search?q=
// @desc    Address / place search (OpenStreetMap), limited to Pakistan
// @access  Public
router.get('/search', [
  query('q').trim().isLength({ min: 3, max: 120 }).withMessage('Type at least 3 characters')
], validate, asyncHandler(async (req, res) => {
  try {
    const results = await geo.searchPlaces(req.query.q);
    res.json({ results });
  } catch (error) {
    res.status(502).json({ message: 'Address search is unavailable right now', results: [] });
  }
}));

// @route   GET /api/locations/reverse?lat=&lng=
// @desc    Address for a map position
// @access  Public
router.get('/reverse', [
  query('lat').isFloat({ min: -90, max: 90 }),
  query('lng').isFloat({ min: -180, max: 180 })
], validate, asyncHandler(async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  try {
    res.json(await geo.reverseGeocode(lat, lng));
  } catch (error) {
    // Still usable without a street name.
    res.json({ address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, fullAddress: '', city: '', province: '', coordinates: [lat, lng], approximate: true });
  }
}));

// @route   GET /api/locations/route?from=lat,lng&to=lat,lng&turns=1
// @desc    Driving route for the map; falls back to a straight line
// @access  Public
router.get('/route', [
  query('from').matches(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/),
  query('to').matches(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/)
], validate, asyncHandler(async (req, res) => {
  const from = req.query.from.split(',').map(Number);
  const to = req.query.to.split(',').map(Number);
  try {
    res.json(await geo.drivingRoute(from, to, { turns: req.query.turns === '1' }));
  } catch (error) {
    const km = calculateDistance(from, to);
    res.json({
      distanceKm: Math.round(km * 10) / 10,
      durationMin: Math.max(3, Math.round((km / 25) * 60)),
      path: [from, to],
      approximate: true
    });
  }
}));

// @route   POST /api/locations/geocode
// @desc    Convert coordinates to address
// @access  Public
router.post('/geocode', [
  body('coordinates')
    .isArray({ min: 2, max: 2 })
    .withMessage('Coordinates must be an array of 2 numbers [lat, lng]'),
  body('coordinates.*')
    .isNumeric()
    .withMessage('Coordinates must be numbers')
], validate, optionalAuth, asyncHandler(async (req, res) => {
  const { coordinates } = req.body;
  const [lat, lng] = coordinates;

  // For now, we'll use a simple reverse geocoding simulation
  // In production, you would integrate with Google Maps API or similar service
  const address = await reverseGeocode(lat, lng);

  res.json({
    coordinates: { lat, lng },
    address,
    formatted_address: `${address.street}, ${address.city}, ${address.province}, Pakistan`
  });
}));

// @route   POST /api/locations/geocode-address
// @desc    Convert address to coordinates
// @access  Public
router.post('/geocode-address', [
  body('address')
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Address must be between 5 and 200 characters')
], validate, optionalAuth, asyncHandler(async (req, res) => {
  const { address } = req.body;

  // For now, we'll use a simple geocoding simulation
  // In production, you would integrate with Google Maps API or similar service
  const coordinates = await geocodeAddress(address);

  res.json({
    address,
    coordinates,
    formatted_address: address
  });
}));

// @route   GET /api/locations/nearby-mechanics
// @desc    Find nearby mechanics
// @access  Public
router.get('/nearby-mechanics', [
  query('lat').isFloat({ min: -90, max: 90 }).withMessage('lat must be a valid latitude'),
  query('lng').isFloat({ min: -180, max: 180 }).withMessage('lng must be a valid longitude'),
  query('maxDistance')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Max distance must be between 1 and 100 km')
], validate, optionalAuth, asyncHandler(async (req, res) => {
  // Coordinates are stored app-wide as [lat, lng].
  const coordinates = [Number(req.query.lat), Number(req.query.lng)];
  const maxDistance = Number(req.query.maxDistance) || 50;

  const Mechanic = require('../models/Mechanic');
  const User = require('../models/User');
  const { distanceKm, roughlyNear } = require('../utils/serviceLifecycle');

  // Locations live on the User document (2dsphere index), not on Mechanic.
  const nearbyUsers = await User.find({
    role: 'mechanic',
    location: roughlyNear(coordinates, maxDistance)
  }).select('location');

  const mechanics = await Mechanic.find({
    user: { $in: nearbyUsers.filter((u) => distanceKm(u.location.coordinates, coordinates) <= maxDistance).map((u) => u._id) },
    'availability.isAvailable': true,
    verificationStatus: 'approved',
    isActive: true
  }).populate('user', 'name avatar location');

  const nearbyMechanics = mechanics.filter((m) => require('../utils/jobDispatch').worksAt(m)).map(mechanic => {
    const distance = mechanic.user.location ?
      calculateDistance(coordinates, mechanic.user.location.coordinates) :
      Infinity;

    return {
      id: mechanic._id,
      name: (mechanic.user.name || 'Mechanic').split(' ')[0],
      avatar: mechanic.user.avatar,
      rating: { average: mechanic.rating?.average || 0, count: mechanic.rating?.count || 0 },
      specialties: mechanic.specialties,
      experience: mechanic.experience,
      // This list is public: approximate position only (~1 km), no phone or address.
      location: mechanic.user.location?.coordinates?.length === 2 ? {
        type: 'Point',
        coordinates: mechanic.user.location.coordinates.map((n) => Math.round(n * 100) / 100),
        city: mechanic.user.location.city
      } : null,
      distance: Math.max(0.5, Math.round(distance * 2) / 2),
      eta: Math.round(distance * 2), // Rough estimate: 2 minutes per km
      minPrice: mechanic.minPrice,
      hourlyRate: mechanic.hourlyRate
    };
  });

  nearbyMechanics.sort((a, b) => a.distance - b.distance);

  res.json({
    mechanics: nearbyMechanics,
    totalFound: nearbyMechanics.length,
    searchRadius: maxDistance
  });
}));

// @route   GET /api/locations/cities
// @desc    Get list of Pakistani cities
// @access  Public
router.get('/cities', asyncHandler(async (req, res) => {
  const cities = [
    { name: 'Karachi', province: 'Sindh', coordinates: [24.8607, 67.0011] },
    { name: 'Lahore', province: 'Punjab', coordinates: [31.5204, 74.3587] },
    { name: 'Islamabad', province: 'Federal', coordinates: [33.6844, 73.0479] },
    { name: 'Rawalpindi', province: 'Punjab', coordinates: [33.5651, 73.0169] },
    { name: 'Faisalabad', province: 'Punjab', coordinates: [31.4504, 73.1350] },
    { name: 'Multan', province: 'Punjab', coordinates: [30.1575, 71.5249] },
    { name: 'Peshawar', province: 'KPK', coordinates: [34.0151, 71.5249] },
    { name: 'Quetta', province: 'Balochistan', coordinates: [30.1798, 66.9750] },
    { name: 'Sialkot', province: 'Punjab', coordinates: [32.4945, 74.5229] },
    { name: 'Gujranwala', province: 'Punjab', coordinates: [32.1877, 74.1945] },
    { name: 'Hyderabad', province: 'Sindh', coordinates: [25.3960, 68.3578] },
    { name: 'Sukkur', province: 'Sindh', coordinates: [27.7052, 68.8574] },
    { name: 'Larkana', province: 'Sindh', coordinates: [27.5590, 68.2120] },
    { name: 'Nawabshah', province: 'Sindh', coordinates: [26.2442, 68.4100] },
    { name: 'Mirpur Khas', province: 'Sindh', coordinates: [25.5260, 69.0119] },
    { name: 'Jacobabad', province: 'Sindh', coordinates: [28.2810, 68.4378] },
    { name: 'Shikarpur', province: 'Sindh', coordinates: [27.9556, 68.6383] },
    { name: 'Kandhkot', province: 'Sindh', coordinates: [28.2439, 69.1823] },
    { name: 'Kashmore', province: 'Sindh', coordinates: [28.4326, 69.5847] },
    { name: 'Ghotki', province: 'Sindh', coordinates: [28.0060, 69.3160] }
  ];

  res.json({ cities });
}));

// @route   GET /api/locations/provinces
// @desc    Get list of Pakistani provinces
// @access  Public
router.get('/provinces', asyncHandler(async (req, res) => {
  const provinces = [
    { name: 'Punjab', code: 'PB' },
    { name: 'Sindh', code: 'SD' },
    { name: 'Khyber Pakhtunkhwa', code: 'KP' },
    { name: 'Balochistan', code: 'BA' },
    { name: 'Federal', code: 'FD' },
    { name: 'Azad Kashmir', code: 'AJ' },
    { name: 'Gilgit-Baltistan', code: 'GB' }
  ];

  res.json({ provinces });
}));

// Helper function to calculate distance between two coordinates
function calculateDistance(coord1, coord2) {
  const R = 6371; // Earth's radius in kilometers
  const dLat = (coord2[0] - coord1[0]) * Math.PI / 180;
  const dLon = (coord2[1] - coord1[1]) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(coord1[0] * Math.PI / 180) * Math.cos(coord2[0] * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

// Mock reverse geocoding function
async function reverseGeocode(lat, lng) {
  // This is a mock implementation
  // In production, use Google Maps Geocoding API or similar
  await new Promise(resolve => setTimeout(resolve, 100)); // Simulate API call
  
  // Simple mock based on coordinates
  if (lat >= 24.5 && lat <= 25.5 && lng >= 66.5 && lng <= 68.5) {
    return {
      street: 'Main Street',
      city: 'Karachi',
      province: 'Sindh',
      country: 'Pakistan'
    };
  } else if (lat >= 31.0 && lat <= 32.0 && lng >= 73.5 && lng <= 75.0) {
    return {
      street: 'The Mall',
      city: 'Lahore',
      province: 'Punjab',
      country: 'Pakistan'
    };
  } else if (lat >= 33.0 && lat <= 34.0 && lng >= 72.5 && lng <= 74.0) {
    return {
      street: 'Blue Area',
      city: 'Islamabad',
      province: 'Federal',
      country: 'Pakistan'
    };
  } else {
    return {
      street: 'Unknown Street',
      city: 'Unknown City',
      province: 'Unknown Province',
      country: 'Pakistan'
    };
  }
}

// Mock geocoding function
async function geocodeAddress(address) {
  // This is a mock implementation
  // In production, use Google Maps Geocoding API or similar
  await new Promise(resolve => setTimeout(resolve, 100)); // Simulate API call
  
  // Simple mock based on city names
  const cityCoordinates = {
    'karachi': [24.8607, 67.0011],
    'lahore': [31.5204, 74.3587],
    'islamabad': [33.6844, 73.0479],
    'rawalpindi': [33.5651, 73.0169],
    'faisalabad': [31.4504, 73.1350],
    'multan': [30.1575, 71.5249],
    'peshawar': [34.0151, 71.5249],
    'quetta': [30.1798, 66.9750]
  };

  const lowerAddress = address.toLowerCase();
  for (const [city, coords] of Object.entries(cityCoordinates)) {
    if (lowerAddress.includes(city)) {
      return coords;
    }
  }

  // Default to Islamabad if no match
  return [33.6844, 73.0479];
}

module.exports = router;
