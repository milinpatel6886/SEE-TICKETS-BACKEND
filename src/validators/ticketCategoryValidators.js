const { body } = require('express-validator');

const createTicketCategoryValidator = [
  body('categoryName').trim().notEmpty().withMessage('Category name is required'),
  body('price').isFloat({ min: 0 }).withMessage('Price must be a non-negative number'),
  body('quantity').isInt({ min: 0 }).withMessage('Quantity must be a non-negative integer'),
  body('saleStartDate').isISO8601().withMessage('Valid sale start date is required'),
  body('saleEndDate').isISO8601().withMessage('Valid sale end date is required'),
  body('bookingLimit').optional().isInt({ min: 1 }),
  body('benefitsIncluded').optional().isArray(),
];

module.exports = { createTicketCategoryValidator };
