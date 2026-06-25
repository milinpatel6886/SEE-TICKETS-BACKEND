const { Event, Booking, Ticket, User } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { notifyEventCancellation } = require('../../services/notificationService');

// GET /api/v1/admin/events?status=&organizerId=&search=&page=&limit=
const listAllEvents = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;

  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.organizerId) filter.organizer = req.query.organizerId;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.isFeatured !== undefined) filter.isFeatured = req.query.isFeatured === 'true';
  if (req.query.search) filter.$text = { $search: req.query.search };

  const [events, total] = await Promise.all([
    Event.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('organizer', 'name email organizationName'),
    Event.countDocuments(filter),
  ]);

  return ApiResponse.success(res, 200, 'Events fetched', { events }, { page, limit, total, pages: Math.ceil(total / limit) });
});

// GET /api/v1/admin/events/:eventId
const getEventDetails = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId).populate('organizer', 'name email mobileNumber organizationName isActive');
  if (!event) throw ApiError.notFound('Event not found');

  const [bookingCount, ticketCount] = await Promise.all([
    Booking.countDocuments({ event: event._id, status: 'paid' }),
    Ticket.countDocuments({ event: event._id }),
  ]);

  return ApiResponse.success(res, 200, 'Event details fetched', { event, bookingCount, ticketCount });
});

// PATCH /api/v1/admin/events/:eventId/feature
const setFeatured = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');

  event.isFeatured = req.body.isFeatured !== undefined ? !!req.body.isFeatured : !event.isFeatured;
  await event.save();

  return ApiResponse.success(res, 200, `Event ${event.isFeatured ? 'featured' : 'unfeatured'} successfully`, { event });
});

// PATCH /api/v1/admin/events/:eventId/cancel
// Admin-level forced cancellation, overriding organizer ownership entirely.
const forceCancel = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');

  if (event.status === 'cancelled') {
    throw ApiError.badRequest('Event is already cancelled');
  }

  event.status = 'cancelled';
  event.cancelledAt = new Date();
  event.cancellationReason = req.body.reason || 'Cancelled by platform administrator';
  event.isPublic = false;
  await event.save();

  const bookings = await Booking.find({ event: event._id, status: 'paid' }).populate('client');
  const notified = new Set();
  for (const booking of bookings) {
    if (notified.has(booking.client._id.toString())) continue;
    notified.add(booking.client._id.toString());
    // eslint-disable-next-line no-await-in-loop
    await notifyEventCancellation({ user: booking.client, event, reason: event.cancellationReason });
  }

  await Ticket.updateMany({ event: event._id, status: 'upcoming' }, { status: 'cancelled', cancelledAt: new Date() });

  return ApiResponse.success(res, 200, 'Event forcefully cancelled by admin', { event, clientsNotified: notified.size });
});

// PATCH /api/v1/admin/events/:eventId/unpublish
// Pulls an event from public listing without fully cancelling it (e.g. pending review).
const unpublishEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');

  event.status = 'draft';
  event.isPublic = false;
  await event.save();

  return ApiResponse.success(res, 200, 'Event unpublished and hidden from public listing', { event });
});

// DELETE /api/v1/admin/events/:eventId
const forceDeleteEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');

  if (event.totalTicketsSold > 0 && !req.query.force) {
    throw ApiError.badRequest(
      'This event has ticket sales. Pass ?force=true to delete anyway (this does NOT refund clients), or use force-cancel instead to preserve records.'
    );
  }

  await event.deleteOne();
  return ApiResponse.success(res, 200, 'Event deleted by admin');
});

module.exports = { listAllEvents, getEventDetails, setFeatured, forceCancel, unpublishEvent, forceDeleteEvent };
