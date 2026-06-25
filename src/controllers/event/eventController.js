const { Event, EventSchedule, EventGuide, Artist, TicketCategory, EventArchive } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { EVENT_STATUS, USER_ROLES } = require('../../config/constants');
const { notifyEventCancellation } = require('../../services/notificationService');
const { User, Ticket, Booking } = require('../../models');

// Helper: ensures the requesting organizer owns the event (or is super_admin)
const ensureOwnership = (event, user) => {
  if (user.role === USER_ROLES.SUPER_ADMIN) return;
  if (event.organizer.toString() !== user._id.toString()) {
    throw ApiError.forbidden('You do not have access to this event');
  }
};

// POST /api/v1/organizer/events/create
const createEvent = asyncHandler(async (req, res) => {
  const body = req.body;

  const event = await Event.create({
    organizer: req.user._id,
    eventName: body.eventName,
    shortDescription: body.shortDescription,
    fullDescription: body.fullDescription,
    category: body.category,
    tags: body.tags || [],
    eventStartDate: body.eventStartDate,
    eventEndDate: body.eventEndDate,
    startTime: body.startTime,
    endTime: body.endTime,
    venue: body.venue,
    media: body.media || {},
    status: EVENT_STATUS.DRAFT,
  });

  // Optional nested creation in the same call: schedules, guides
  if (Array.isArray(body.schedules) && body.schedules.length) {
    const scheduleDocs = body.schedules.map((s, idx) => ({ ...s, event: event._id, order: s.order ?? idx }));
    await EventSchedule.insertMany(scheduleDocs);
  }

  if (Array.isArray(body.eventGuide) && body.eventGuide.length) {
    const guideDocs = body.eventGuide.map((g, idx) => ({ ...g, event: event._id, order: g.order ?? idx }));
    await EventGuide.insertMany(guideDocs);
  }

  return ApiResponse.created(res, 'Event created successfully', { event });
});

// PUT /api/v1/organizer/events/update/:eventId
const updateEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');
  ensureOwnership(event, req.user);

  const restrictedFields = ['organizer', '_id', 'status', 'totalTicketsSold', 'totalRevenue'];
  const updates = { ...req.body };
  restrictedFields.forEach((f) => delete updates[f]);

  Object.assign(event, updates);
  await event.save();

  return ApiResponse.success(res, 200, 'Event updated successfully', { event });
});

// GET /api/v1/organizer/events/details/:eventId
const getEventDetails = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId).populate('organizer', 'name email organizationName');
  if (!event) throw ApiError.notFound('Event not found');

  // Public route allows anyone to view published events; organizer routes check ownership upstream
  if (req.user) {
    if (req.user.role !== USER_ROLES.SUPER_ADMIN && event.organizer._id.toString() !== req.user._id.toString()) {
      if (event.status !== EVENT_STATUS.PUBLISHED) {
        throw ApiError.forbidden('You do not have access to this event');
      }
    }
  } else if (event.status !== EVENT_STATUS.PUBLISHED) {
    throw ApiError.notFound('Event not found');
  }

  const [schedules, guides, artists, ticketCategories] = await Promise.all([
    EventSchedule.find({ event: event._id }).sort({ order: 1 }),
    EventGuide.find({ event: event._id }).sort({ order: 1 }),
    Artist.find({ event: event._id }).sort({ order: 1 }),
    TicketCategory.find({ event: event._id }),
  ]);

  return ApiResponse.success(res, 200, 'Event details fetched', {
    event,
    schedules,
    guides,
    artists,
    ticketCategories,
  });
});

// DELETE /api/v1/organizer/events/delete/:eventId
const deleteEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');
  ensureOwnership(event, req.user);

  if (event.totalTicketsSold > 0) {
    throw ApiError.badRequest('Cannot delete an event with existing ticket sales. Cancel it instead.');
  }

  await Promise.all([
    EventSchedule.deleteMany({ event: event._id }),
    EventGuide.deleteMany({ event: event._id }),
    Artist.deleteMany({ event: event._id }),
    TicketCategory.deleteMany({ event: event._id }),
    event.deleteOne(),
  ]);

  return ApiResponse.success(res, 200, 'Event deleted successfully');
});

// GET /api/v1/organizer/events (organizer's own events list)
const listMyEvents = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;
  const filter = { organizer: req.user._id };
  if (req.query.status) filter.status = req.query.status;

  const [events, total] = await Promise.all([
    Event.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Event.countDocuments(filter),
  ]);

  return ApiResponse.success(res, 200, 'Events fetched', { events }, { page, limit, total, pages: Math.ceil(total / limit) });
});

// GET /api/v1/events (public listing)
const listPublicEvents = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;

  const filter = { status: EVENT_STATUS.PUBLISHED, isPublic: true };
  if (req.query.category) filter.category = req.query.category;
  if (req.query.city) filter['venue.city'] = new RegExp(req.query.city, 'i');
  if (req.query.search) filter.$text = { $search: req.query.search };

  const [events, total] = await Promise.all([
    Event.find(filter)
      .sort({ isFeatured: -1, eventStartDate: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Event.countDocuments(filter),
  ]);

  return ApiResponse.success(res, 200, 'Events fetched', { events }, { page, limit, total, pages: Math.ceil(total / limit) });
});

// PATCH /api/v1/organizer/events/publish/:eventId
const publishEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');
  ensureOwnership(event, req.user);

  const ticketCategoryCount = await TicketCategory.countDocuments({ event: event._id });
  if (ticketCategoryCount === 0) {
    throw ApiError.badRequest('Add at least one ticket category before publishing');
  }

  event.status = EVENT_STATUS.PUBLISHED;
  await event.save();

  return ApiResponse.success(res, 200, 'Event published successfully', { event });
});

// PATCH /api/v1/organizer/events/cancel/:eventId
const cancelEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');
  ensureOwnership(event, req.user);

  if (event.status === EVENT_STATUS.CANCELLED) {
    throw ApiError.badRequest('Event is already cancelled');
  }

  event.status = EVENT_STATUS.CANCELLED;
  event.cancelledAt = new Date();
  event.cancellationReason = req.body.reason || 'No reason provided';
  await event.save();

  // Notify all clients with active bookings for this event
  const bookings = await Booking.find({ event: event._id, status: 'paid' }).populate('client');
  const notifiedClientIds = new Set();
  for (const booking of bookings) {
    if (notifiedClientIds.has(booking.client._id.toString())) continue;
    notifiedClientIds.add(booking.client._id.toString());
    // eslint-disable-next-line no-await-in-loop
    await notifyEventCancellation({ user: booking.client, event, reason: event.cancellationReason });
  }

  await Ticket.updateMany({ event: event._id, status: { $in: ['upcoming'] } }, { status: 'cancelled', cancelledAt: new Date() });

  return ApiResponse.success(res, 200, 'Event cancelled successfully', { event });
});

module.exports = {
  createEvent,
  updateEvent,
  getEventDetails,
  deleteEvent,
  listMyEvents,
  listPublicEvents,
  publishEvent,
  cancelEvent,
};
