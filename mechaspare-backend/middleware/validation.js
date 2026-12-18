const { body, param, query } = require('express-validator');

// User validation rules
const userValidation = {
  register: [
    body('name')
      .trim()
      .isLength({ min: 2, max: 50 })
      .withMessage('Name must be between 2 and 50 characters'),
    body('email')
      .isEmail()
      .normalizeEmail()
      .withMessage('Please provide a valid email'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters long'),
    body('phone')
      .matches(/^(\+92|0)?[0-9]{10}$/)
      .withMessage('Please provide a valid Pakistani phone number'),
    body('role')
      .optional()
      .isIn(['customer', 'mechanic'])
      .withMessage('Role must be either customer or mechanic')
  ],
  
  login: [
    body('email')
      .isEmail()
      .normalizeEmail()
      .withMessage('Please provide a valid email'),
    body('password')
      .notEmpty()
      .withMessage('Password is required'),
    body('role')
      .optional()
      .isIn(['customer', 'mechanic', 'admin'])
      .withMessage('Role must be customer, mechanic or admin')
  ]
};

// Service request validation
const serviceValidation = {
  create: [
    body('serviceType')
      .isIn(['emergency', 'maintenance', 'repair', 'diagnostic'])
      .withMessage('Invalid service type'),
    body('vehicle.make')
      .trim()
      .notEmpty()
      .withMessage('Vehicle make is required'),
    body('vehicle.model')
      .trim()
      .notEmpty()
      .withMessage('Vehicle model is required'),
    body('vehicle.year')
      .isInt({ min: 1900, max: new Date().getFullYear() + 1 })
      .withMessage('Invalid vehicle year'),
    body('issue')
      .trim()
      .isLength({ min: 10, max: 500 })
      .withMessage('Issue description must be between 10 and 500 characters'),
    body('location.coordinates')
      .isArray({ min: 2, max: 2 })
      .withMessage('Coordinates must be an array of 2 numbers [lat, lng]'),
    body('location.coordinates.*')
      .isNumeric()
      .withMessage('Coordinates must be numbers'),
    body('pricing.customerOffer')
      .isFloat({ min: 0 })
      .withMessage('Customer offer must be a positive number')
  ],
  
  nearbyMechanics: [
    body('location.coordinates')
      .isArray({ min: 2, max: 2 })
      .withMessage('Coordinates must be an array of 2 numbers [lat, lng]'),
    body('customerOffer')
      .isFloat({ min: 0 })
      .withMessage('Customer offer must be a positive number')
  ]
};

// Spare parts validation
const sparePartsValidation = {
  create: [
    body('name')
      .trim()
      .isLength({ min: 2, max: 100 })
      .withMessage('Part name must be between 2 and 100 characters'),
    body('partNumber')
      .trim()
      .isLength({ min: 3, max: 50 })
      .withMessage('Part number must be between 3 and 50 characters'),
    body('category')
      .isIn(['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'Tyres', 'Body', 'Interior', 'Exterior'])
      .withMessage('Invalid category'),
    body('brand')
      .trim()
      .isLength({ min: 2, max: 50 })
      .withMessage('Brand must be between 2 and 50 characters'),
    body('price')
      .isFloat({ min: 0 })
      .withMessage('Price must be a positive number'),
    body('stock')
      .isInt({ min: 0 })
      .withMessage('Stock must be a non-negative integer')
  ]
};

// Order validation
const orderValidation = {
  create: [
    body('items')
      .isArray({ min: 1 })
      .withMessage('At least one item is required'),
    body('items.*.part')
      .isMongoId()
      .withMessage('Invalid part id'),
    body('items.*.quantity')
      .isInt({ min: 1 })
      .withMessage('Quantity must be >= 1'),
    body('shippingAddress.fullName')
      .isLength({ min: 2 })
      .withMessage('Full name is required'),
    body('shippingAddress.phone')
      .matches(/^(\+92|0)?[0-9]{10}$/)
      .withMessage('Valid phone is required'),
    body('shippingAddress.addressLine1')
      .isLength({ min: 3 })
      .withMessage('Address is required'),
    body('shippingAddress.city')
      .notEmpty()
      .withMessage('City is required'),
    body('shippingAddress.province')
      .notEmpty()
      .withMessage('Province is required')
  ]
};

// Cart validation
const cartValidation = {
  addItem: [
    body('partId')
      .isMongoId()
      .withMessage('Invalid part id'),
    body('quantity')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Quantity must be >= 1')
  ],
  
  updateItem: [
    param('partId')
      .isMongoId(),
    body('quantity')
      .isInt({ min: 1 })
      .withMessage('Quantity must be >= 1')
  ]
};

// Export authValidations as an alias for userValidation (for backward compatibility)
const authValidations = userValidation;

module.exports = {
  userValidation,
  authValidations, // Alias for userValidation
  serviceValidation,
  sparePartsValidation,
  orderValidation,
  cartValidation
};