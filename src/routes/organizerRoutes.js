const express = require('express');
const eventController = require('../controllers/event/eventController');
const eventMediaController = require('../controllers/event/eventMediaController');
const artistController = require('../controllers/artist/artistController');
const scheduleController = require('../controllers/event/eventScheduleController');
const guideController = require('../controllers/event/eventGuideController');
const ticketCategoryController = require('../controllers/organizer/ticketCategoryController');
const reportController = require('../controllers/organizer/reportController');
const scannerManagementController = require('../controllers/scanner/scannerManagementController');

const { protect, restrictTo } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { upload, setUploadFolder } = require('../middleware/upload');
const { createEventValidator, updateEventValidator } = require('../validators/eventValidators');
const { createTicketCategoryValidator } = require('../validators/ticketCategoryValidators');
const { createScannerValidator } = require('../validators/scannerValidators');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

router.use(protect, restrictTo(USER_ROLES.ORGANIZER, USER_ROLES.SUPER_ADMIN));

// ---- Event CRUD ----
router.get('/events', eventController.listMyEvents);
router.post('/events/create', createEventValidator, validate, eventController.createEvent);
router.put('/events/update/:eventId', updateEventValidator, validate, eventController.updateEvent);
router.get('/events/details/:eventId', eventController.getEventDetails);
router.delete('/events/delete/:eventId', eventController.deleteEvent);
router.patch('/events/publish/:eventId', eventController.publishEvent);
router.patch('/events/cancel/:eventId', eventController.cancelEvent);

// ---- Media ----
router.post(
  '/events/:eventId/media/banner',
  setUploadFolder('banners'),
  upload.single('heroBannerImage'),
  eventMediaController.uploadHeroBanner
);
router.post(
  '/events/:eventId/media/gallery',
  setUploadFolder('gallery'),
  upload.array('galleryImages', 20),
  eventMediaController.uploadGalleryImages
);
router.post(
  '/events/:eventId/media/videos',
  setUploadFolder('videos'),
  upload.array('promotionalVideos', 5),
  eventMediaController.uploadPromotionalVideos
);
router.post(
  '/events/:eventId/media/sponsors',
  setUploadFolder('sponsors'),
  upload.array('sponsorLogos', 20),
  eventMediaController.uploadSponsorLogos
);
router.delete('/events/:eventId/media/gallery', eventMediaController.removeGalleryImage);

// ---- Artists ----
router.post('/events/:eventId/artists', setUploadFolder('artists'), upload.single('artistImage'), artistController.addArtist);
router.put('/events/:eventId/artists/:artistId', setUploadFolder('artists'), upload.single('artistImage'), artistController.updateArtist);
router.delete('/events/:eventId/artists/:artistId', artistController.deleteArtist);

// ---- Schedules ----
router.post('/events/:eventId/schedules', scheduleController.addScheduleSlot);
router.post('/events/:eventId/schedules/bulk', scheduleController.addScheduleSlotsBulk);
router.put('/events/:eventId/schedules/:slotId', scheduleController.updateScheduleSlot);
router.delete('/events/:eventId/schedules/:slotId', scheduleController.deleteScheduleSlot);

// ---- Guides ----
router.post('/events/:eventId/guides', guideController.addGuide);
router.post('/events/:eventId/guides/bulk', guideController.addGuidesBulk);
router.put('/events/:eventId/guides/:guideId', guideController.updateGuide);
router.delete('/events/:eventId/guides/:guideId', guideController.deleteGuide);

// ---- Ticket Categories ----
router.post(
  '/events/:eventId/ticket-categories',
  createTicketCategoryValidator,
  validate,
  ticketCategoryController.createTicketCategory
);
router.put('/events/:eventId/ticket-categories/:categoryId', ticketCategoryController.updateTicketCategory);
router.delete('/events/:eventId/ticket-categories/:categoryId', ticketCategoryController.deleteTicketCategory);

// ---- Scanners ----
router.post('/scanners/create', createScannerValidator, validate, scannerManagementController.createScanner);
router.get('/scanners/list', scannerManagementController.listScanners);
router.patch('/scanners/:scannerId/revoke', scannerManagementController.revokeScanner);
router.patch('/scanners/:scannerId/reactivate', scannerManagementController.reactivateScanner);
router.delete('/scanners/:scannerId', scannerManagementController.deleteScanner);

// ---- Reports ----
router.get('/events/:eventId/reports/attendance', reportController.getAttendanceReport);
router.get('/events/:eventId/reports/entry-timeline', reportController.getEntryTimelineReport);
router.get('/events/:eventId/reports/scanner-performance', reportController.getScannerPerformanceReport);
router.get('/events/:eventId/reports/ticket-category', reportController.getTicketCategoryReport);
router.get('/events/:eventId/reports/full', reportController.getFullReport);
router.get('/events/:eventId/reports/export', reportController.exportReport);

module.exports = router;
