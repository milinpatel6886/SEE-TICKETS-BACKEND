const { body } = require('express-validator');

const initiateBookingValidator = [
  body('eventId').notEmpty().withMessage('eventId is required').isMongoId().withMessage('Invalid eventId'),
  body('items').isArray({ min: 1 }).withMessage('At least one ticket item is required'),
  body('items.*.ticketCategoryId').isMongoId().withMessage('Invalid ticketCategoryId'),
  body('items.*.quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
  body('contactEmail').optional().isEmail(),
  body('contactMobile').optional().isString(),
];

const verifyPaymentValidator = [
  body('bookingId').notEmpty().withMessage('bookingId is required'),
  body('razorpay_order_id').notEmpty().withMessage('razorpay_order_id is required'),
  body('razorpay_payment_id').notEmpty().withMessage('razorpay_payment_id is required'),
  body('razorpay_signature').notEmpty().withMessage('razorpay_signature is required'),
];

module.exports = { initiateBookingValidator, verifyPaymentValidator };
