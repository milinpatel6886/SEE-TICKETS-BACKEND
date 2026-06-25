const mongoose = require('mongoose');
const { Booking, Event, TicketCategory, User } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { generateBookingId } = require('../../utils/qrUtils');
const { BOOKING_STATUS, EVENT_STATUS } = require('../../config/constants');
const razorpayService = require('../../services/razorpayService');
const { issueTicketsForBooking } = require('../../services/ticketService');
const { notifyBookingSuccess, notifyPaymentFailed } = require('../../services/notificationService');
const logger = require('../../utils/logger');

/**
 * POST /api/v1/client/bookings/initiate
 * Body: { eventId, items: [{ ticketCategoryId, quantity }], contactEmail, contactMobile }
 *
 * Validates availability & sale window, locks in pricing, creates a Pending
 * booking, and creates a corresponding Razorpay order for the client to pay.
 */
const initiateBooking = asyncHandler(async (req, res) => {
  const { eventId, items, contactEmail, contactMobile } = req.body;

  if (!Array.isArray(items) || !items.length) {
    throw ApiError.badRequest('At least one ticket item is required');
  }

  const event = await Event.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found');
  if (event.status !== EVENT_STATUS.PUBLISHED) {
    throw ApiError.badRequest('This event is not currently open for booking');
  }

  const bookingItems = [];
  let totalAmount = 0;
  let totalQuantity = 0;

  for (const item of items) {
    // eslint-disable-next-line no-await-in-loop
    const category = await TicketCategory.findOne({ _id: item.ticketCategoryId, event: eventId });
    if (!category) throw ApiError.notFound(`Ticket category not found: ${item.ticketCategoryId}`);

    const now = new Date();
    if (!category.isActive) throw ApiError.badRequest(`${category.categoryName} is not currently available`);
    if (now < category.saleStartDate) throw ApiError.badRequest(`Sale for ${category.categoryName} has not started yet`);
    if (now > category.saleEndDate) throw ApiError.badRequest(`Sale for ${category.categoryName} has ended`);
    if (item.quantity > category.bookingLimit) {
      throw ApiError.badRequest(`Maximum ${category.bookingLimit} tickets allowed per booking for ${category.categoryName}`);
    }
    const remaining = category.quantity - category.quantitySold;
    if (item.quantity > remaining) {
      throw ApiError.badRequest(`Only ${remaining} tickets remaining for ${category.categoryName}`);
    }

    const subtotal = category.price * item.quantity;
    bookingItems.push({
      ticketCategory: category._id,
      categoryName: category.categoryName,
      unitPrice: category.price,
      quantity: item.quantity,
      subtotal,
    });
    totalAmount += subtotal;
    totalQuantity += item.quantity;
  }

  const bookingId = generateBookingId();

  const booking = await Booking.create({
    bookingId,
    client: req.user._id,
    event: event._id,
    items: bookingItems,
    totalQuantity,
    totalAmount,
    currency: 'INR',
    status: BOOKING_STATUS.PENDING,
    contactEmail: contactEmail || req.user.email,
    contactMobile: contactMobile || req.user.mobileNumber,
  });

  let razorpayOrder;
  try {
    razorpayOrder = await razorpayService.createOrder({
      amountInRupees: totalAmount,
      currency: 'INR',
      receipt: bookingId,
      notes: { bookingId, eventId: event._id.toString(), clientId: req.user._id.toString() },
    });
  } catch (err) {
    logger.error(`Razorpay order creation failed for booking ${bookingId}: ${err.message}`);
    booking.status = BOOKING_STATUS.FAILED;
    await booking.save();
    throw ApiError.internal('Failed to initiate payment. Please try again.');
  }

  booking.razorpayOrderId = razorpayOrder.id;
  await booking.save();

  return ApiResponse.created(res, 'Booking initiated. Proceed to payment.', {
    booking,
    razorpayOrder,
    razorpayKeyId: process.env.RAZORPAY_KEY_ID,
  });
});

/**
 * POST /api/v1/client/bookings/verify-payment
 * Body: { bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature }
 *
 * Called by the frontend after Razorpay Checkout succeeds. Verifies the
 * signature, marks the booking paid, increments category sold counts
 * atomically, and triggers ticket issuance.
 */
const verifyPayment = asyncHandler(async (req, res) => {
  const { bookingId, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;

  if (!bookingId || !orderId || !paymentId || !signature) {
    throw ApiError.badRequest('Missing payment verification fields');
  }

  const booking = await Booking.findOne({ bookingId, client: req.user._id });
  if (!booking) throw ApiError.notFound('Booking not found');

  if (booking.status === BOOKING_STATUS.PAID) {
    return ApiResponse.success(res, 200, 'Payment already verified', { booking });
  }

  if (booking.razorpayOrderId !== orderId) {
    throw ApiError.badRequest('Order ID mismatch');
  }

  const isValid = razorpayService.verifyPaymentSignature({ orderId, paymentId, signature });
  if (!isValid) {
    booking.status = BOOKING_STATUS.FAILED;
    await booking.save();
    const event = await Event.findById(booking.event);
    await notifyPaymentFailed({ user: req.user, event, booking });
    throw ApiError.badRequest('Payment signature verification failed');
  }

  // Atomically increment quantitySold per category, guarding against overselling
  for (const item of booking.items) {
    // eslint-disable-next-line no-await-in-loop
    const updated = await TicketCategory.findOneAndUpdate(
      {
        _id: item.ticketCategory,
        $expr: { $lte: [{ $add: ['$quantitySold', item.quantity] }, '$quantity'] },
      },
      { $inc: { quantitySold: item.quantity } },
      { new: true }
    );
    if (!updated) {
      logger.error(`Overselling prevented for category ${item.ticketCategory} on booking ${bookingId}`);
      // Note: payment was already captured by Razorpay at this point; in production
      // trigger an automatic refund here via razorpayService.refundPayment(paymentId).
      throw ApiError.conflict(
        `${item.categoryName} sold out while processing your payment. Please contact support for a refund.`
      );
    }
  }

  booking.status = BOOKING_STATUS.PAID;
  booking.razorpayPaymentId = paymentId;
  booking.razorpaySignature = signature;
  booking.paidAt = new Date();
  await booking.save();

  const event = await Event.findById(booking.event);
  await notifyBookingSuccess({ user: req.user, event, booking });

  // Issue tickets (QR + PDF + notifications) — done inline here for immediate
  // response; for very high-volume events, move this to a queue/worker.
  const tickets = await issueTicketsForBooking(booking, event, req.user);

  return ApiResponse.success(res, 200, 'Payment verified and tickets issued', { booking, tickets });
});

/**
 * POST /api/v1/payments/webhook
 * Razorpay server-to-server webhook (handles cases where the client never
 * returns to call verify-payment, e.g. browser closed after payment).
 * Must use express.raw() body parsing — wired up in server.js for this route.
 */
const razorpayWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const rawBody = req.body; // Buffer, due to express.raw()

  const isValid = razorpayService.verifyWebhookSignature({ rawBody, signature });
  if (!isValid) {
    logger.warn('Razorpay webhook signature verification failed');
    return res.status(400).json({ success: false, message: 'Invalid signature' });
  }

  const payload = JSON.parse(rawBody.toString());
  const event = payload.event;

  if (event === 'payment.captured') {
    const paymentEntity = payload.payload.payment.entity;
    const orderId = paymentEntity.order_id;
    const paymentId = paymentEntity.id;

    const booking = await Booking.findOne({ razorpayOrderId: orderId });
    if (booking && booking.status !== BOOKING_STATUS.PAID) {
      // Re-run the same atomic increment + issuance logic as verifyPayment,
      // guarded for idempotency in case verify-payment already ran.
      let allUpdated = true;
      for (const item of booking.items) {
        // eslint-disable-next-line no-await-in-loop
        const updated = await TicketCategory.findOneAndUpdate(
          {
            _id: item.ticketCategory,
            $expr: { $lte: [{ $add: ['$quantitySold', item.quantity] }, '$quantity'] },
          },
          { $inc: { quantitySold: item.quantity } },
          { new: true }
        );
        if (!updated) allUpdated = false;
      }

      if (allUpdated) {
        booking.status = BOOKING_STATUS.PAID;
        booking.razorpayPaymentId = paymentId;
        booking.paidAt = new Date();
        await booking.save();

        const eventDoc = await Event.findById(booking.event);
        const client = await User.findById(booking.client);
        await notifyBookingSuccess({ user: client, event: eventDoc, booking });
        await issueTicketsForBooking(booking, eventDoc, client);
      } else {
        logger.error(`Webhook: overselling prevented for booking ${booking.bookingId}`);
      }
    }
  } else if (event === 'payment.failed') {
    const paymentEntity = payload.payload.payment.entity;
    const orderId = paymentEntity.order_id;
    const booking = await Booking.findOne({ razorpayOrderId: orderId });
    if (booking && booking.status === BOOKING_STATUS.PENDING) {
      booking.status = BOOKING_STATUS.FAILED;
      await booking.save();
    }
  }

  return res.status(200).json({ success: true });
});

// GET /api/v1/client/bookings/:bookingId
const getBookingDetails = asyncHandler(async (req, res) => {
  const booking = await Booking.findOne({ bookingId: req.params.bookingId, client: req.user._id }).populate(
    'event',
    'eventName eventStartDate eventEndDate venue media'
  );
  if (!booking) throw ApiError.notFound('Booking not found');
  return ApiResponse.success(res, 200, 'Booking details fetched', { booking });
});

// GET /api/v1/client/bookings
const listMyBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ client: req.user._id })
    .sort({ createdAt: -1 })
    .populate('event', 'eventName eventStartDate eventEndDate venue media status');
  return ApiResponse.success(res, 200, 'Bookings fetched', { bookings });
});

module.exports = {
  initiateBooking,
  verifyPayment,
  razorpayWebhook,
  getBookingDetails,
  listMyBookings,
};
