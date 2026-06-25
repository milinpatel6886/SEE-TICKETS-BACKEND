const { body } = require('express-validator');
const { USER_ROLES } = require('../config/constants');

const changeUserRoleValidator = [
  body('role')
    .notEmpty()
    .withMessage('Role is required')
    .isIn(Object.values(USER_ROLES))
    .withMessage('Invalid role'),
];

const deactivateUserValidator = [body('reason').optional().isString().trim()];

const forceCancelEventValidator = [body('reason').optional().isString().trim()];

const setFeaturedValidator = [body('isFeatured').optional().isBoolean()];

module.exports = {
  changeUserRoleValidator,
  deactivateUserValidator,
  forceCancelEventValidator,
  setFeaturedValidator,
};
