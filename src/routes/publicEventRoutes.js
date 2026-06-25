const express = require('express');
const eventController = require('../controllers/event/eventController');
const artistController = require('../controllers/artist/artistController');
const scheduleController = require('../controllers/event/eventScheduleController');
const guideController = require('../controllers/event/eventGuideController');
const ticketCategoryController = require('../controllers/organizer/ticketCategoryController');
const { listEventsValidator } = require('../validators/eventValidators');
const validate = require('../middleware/validate');

const router = express.Router();

// Public, unauthenticated browsing of published events
router.get('/', listEventsValidator, validate, eventController.listPublicEvents);
router.get('/:eventId', eventController.getEventDetails);
router.get('/:eventId/artists', artistController.listArtists);
router.get('/:eventId/schedules', scheduleController.listSchedules);
router.get('/:eventId/guides', guideController.listGuides);
router.get('/:eventId/ticket-categories', ticketCategoryController.listTicketCategories);

module.exports = router;
