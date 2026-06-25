const express = require('express');

const adminUserController = require('../controllers/admin/adminUserController');
const adminEventController = require('../controllers/admin/adminEventController');
const adminBookingController = require('../controllers/admin/adminBookingController');
const adminAnalyticsController = require('../controllers/admin/adminAnalyticsController');
const adminNotificationController = require('../controllers/admin/adminNotificationController');

const { protect, restrictTo } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  changeUserRoleValidator,
  deactivateUserValidator,
  forceCancelEventValidator,
  setFeaturedValidator,
} = require('../validators/adminValidators');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

// Every route below requires a logged-in super_admin. This is the ONLY
// place in the API where USER_ROLES.SUPER_ADMIN is the sole allowed role —
// organizer routes separately allow super_admin through as a bypass for
// support purposes, but platform-wide management lives here exclusively.
router.use(protect, restrictTo(USER_ROLES.SUPER_ADMIN));

// ---- User management ----
router.get('/users', adminUserController.listUsers);
router.get('/users/:userId', adminUserController.getUserDetails);
router.patch('/users/:userId/deactivate', deactivateUserValidator, validate, adminUserController.deactivateUser);
router.patch('/users/:userId/reactivate', adminUserController.reactivateUser);
router.patch('/users/:userId/role', changeUserRoleValidator, validate, adminUserController.changeUserRole);
router.delete('/users/:userId', adminUserController.deleteUser);

// ---- Platform-wide event management ----
router.get('/events', adminEventController.listAllEvents);
router.get('/events/:eventId', adminEventController.getEventDetails);
router.patch('/events/:eventId/feature', setFeaturedValidator, validate, adminEventController.setFeatured);
router.patch('/events/:eventId/cancel', forceCancelEventValidator, validate, adminEventController.forceCancel);
router.patch('/events/:eventId/unpublish', adminEventController.unpublishEvent);
router.delete('/events/:eventId', adminEventController.forceDeleteEvent);

// ---- Bookings & payments oversight ----
router.get('/bookings', adminBookingController.listAllBookings);
router.get('/bookings/:bookingId', adminBookingController.getBookingDetails);
router.get('/payments/summary', adminBookingController.getPaymentsSummary);

// ---- Analytics dashboard ----
router.get('/analytics/overview', adminAnalyticsController.getOverview);
router.get('/analytics/revenue-trend', adminAnalyticsController.getRevenueTrend);
router.get('/analytics/top-organizers', adminAnalyticsController.getTopOrganizers);
router.get('/analytics/top-events', adminAnalyticsController.getTopEvents);
router.get('/analytics/category-breakdown', adminAnalyticsController.getCategoryBreakdown);

// ---- Notification logs ----
router.get('/notifications', adminNotificationController.listNotifications);
router.get('/notifications/stats/summary', adminNotificationController.getNotificationStats);
router.get('/notifications/:notificationId', adminNotificationController.getNotificationDetails);

module.exports = router;
