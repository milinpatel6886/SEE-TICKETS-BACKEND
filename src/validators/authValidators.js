const { body } = require('express-validator');
const { USER_ROLES } = require('../config/constants');

const registerValidator = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('mobileNumber').trim().notEmpty().withMessage('Mobile number is required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('role')
    .optional()
    .isIn([USER_ROLES.CLIENT, USER_ROLES.ORGANIZER])
    .withMessage('Role must be client or organizer'),
  body('organizationName')
    .if(body('role').equals(USER_ROLES.ORGANIZER))
    .trim()
    .notEmpty()
    .withMessage('Organization name is required for organizer accounts'),
];

const loginValidator = [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
];

module.exports = { registerValidator, loginValidator };
