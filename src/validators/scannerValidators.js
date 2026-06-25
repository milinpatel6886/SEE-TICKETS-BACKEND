const { body } = require('express-validator');
const { SCANNER_ROLES } = require('../config/constants');

const createScannerValidator = [
  body('scannerName').trim().notEmpty().withMessage('Scanner name is required'),
  body('mobileNumber').trim().notEmpty().withMessage('Mobile number is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('eventId').isMongoId().withMessage('Valid eventId is required'),
  body('scannerRole').optional().isIn(Object.values(SCANNER_ROLES)),
];

const activateScannerValidator = [
  body('token').notEmpty().withMessage('Token is required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
];

const scannerLoginValidator = [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
];

module.exports = { createScannerValidator, activateScannerValidator, scannerLoginValidator };
