const express = require('express');
const bookingController = require('../controllers/organizer/bookingController');
const clientTicketController = require('../controllers/client/clientTicketController');
const { protect, restrictTo } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { initiateBookingValidator, verifyPaymentValidator } = require('../validators/bookingValidators');
const { USER_ROLES } = require('../config/constants');

const router = express.Router();

router.use(protect, restrictTo(USER_ROLES.CLIENT, USER_ROLES.SUPER_ADMIN, USER_ROLES.ORGANIZER));

// ---- Bookings ----
router.post('/bookings/initiate', initiateBookingValidator, validate, bookingController.initiateBooking);
router.post('/bookings/verify-payment', verifyPaymentValidator, validate, bookingController.verifyPayment);
router.get('/bookings', bookingController.listMyBookings);
router.get('/bookings/:bookingId', bookingController.getBookingDetails);

// ---- My Tickets ----
router.get('/my-tickets', clientTicketController.listMyTickets);
router.get('/my-tickets/:ticketId', clientTicketController.getTicketDetails);
router.get('/my-tickets/download/:ticketId', clientTicketController.downloadTicketPdf);

module.exports = router;
