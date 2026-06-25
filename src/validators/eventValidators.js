const { body, query } = require('express-validator');

const createEventValidator = [
  body('eventName').trim().notEmpty().withMessage('Event name is required'),
  body('shortDescription').trim().notEmpty().withMessage('Short description is required').isLength({ max: 300 }),
  body('fullDescription').trim().notEmpty().withMessage('Full description is required'),
  body('category').trim().notEmpty().withMessage('Category is required'),
  body('tags').optional().isArray().withMessage('Tags must be an array'),
  body('eventStartDate').isISO8601().withMessage('Valid event start date is required'),
  body('eventEndDate').isISO8601().withMessage('Valid event end date is required'),
  body('startTime').notEmpty().withMessage('Start time is required'),
  body('endTime').notEmpty().withMessage('End time is required'),
  body('venue').isObject().withMessage('Venue information is required'),
  body('venue.venueName').trim().notEmpty().withMessage('Venue name is required'),
  body('venue.fullAddress').trim().notEmpty().withMessage('Venue address is required'),
  body('venue.city').trim().notEmpty().withMessage('City is required'),
  body('venue.state').trim().notEmpty().withMessage('State is required'),
  body('venue.country').trim().notEmpty().withMessage('Country is required'),
];

const updateEventValidator = [
  body('eventName').optional().trim().notEmpty(),
  body('shortDescription').optional().trim().isLength({ max: 300 }),
  body('eventStartDate').optional().isISO8601(),
  body('eventEndDate').optional().isISO8601(),
];

const listEventsValidator = [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isString(),
  query('category').optional().isString(),
  query('city').optional().isString(),
  query('search').optional().isString(),
];

module.exports = { createEventValidator, updateEventValidator, listEventsValidator };
