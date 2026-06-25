const { Event, EventSchedule } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { USER_ROLES } = require('../../config/constants');

const ensureOwnership = async (eventId, user) => {
  const event = await Event.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found');
  if (user.role !== USER_ROLES.SUPER_ADMIN && event.organizer.toString() !== user._id.toString()) {
    throw ApiError.forbidden('You do not have access to this event');
  }
  return event;
};

// POST /api/v1/organizer/events/:eventId/schedules
const addScheduleSlot = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  const slot = await EventSchedule.create({
    event: req.params.eventId,
    dayLabel: req.body.dayLabel,
    date: req.body.date,
    title: req.body.title,
    description: req.body.description || '',
    startTime: req.body.startTime,
    endTime: req.body.endTime,
    order: req.body.order || 0,
  });

  return ApiResponse.created(res, 'Schedule slot added successfully', { slot });
});

// POST /api/v1/organizer/events/:eventId/schedules/bulk
const addScheduleSlotsBulk = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  if (!Array.isArray(req.body.schedules) || !req.body.schedules.length) {
    throw ApiError.badRequest('schedules array is required');
  }

  const docs = req.body.schedules.map((s, idx) => ({ ...s, event: req.params.eventId, order: s.order ?? idx }));
  const slots = await EventSchedule.insertMany(docs);

  return ApiResponse.created(res, 'Schedule slots added successfully', { slots });
});

// PUT /api/v1/organizer/events/:eventId/schedules/:slotId
const updateScheduleSlot = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  const slot = await EventSchedule.findOne({ _id: req.params.slotId, event: req.params.eventId });
  if (!slot) throw ApiError.notFound('Schedule slot not found');

  Object.assign(slot, req.body);
  await slot.save();

  return ApiResponse.success(res, 200, 'Schedule slot updated successfully', { slot });
});

// DELETE /api/v1/organizer/events/:eventId/schedules/:slotId
const deleteScheduleSlot = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);
  const slot = await EventSchedule.findOneAndDelete({ _id: req.params.slotId, event: req.params.eventId });
  if (!slot) throw ApiError.notFound('Schedule slot not found');
  return ApiResponse.success(res, 200, 'Schedule slot removed successfully');
});

// GET /api/v1/events/:eventId/schedules (public)
const listSchedules = asyncHandler(async (req, res) => {
  const schedules = await EventSchedule.find({ event: req.params.eventId }).sort({ date: 1, order: 1 });
  return ApiResponse.success(res, 200, 'Schedules fetched', { schedules });
});

module.exports = {
  addScheduleSlot,
  addScheduleSlotsBulk,
  updateScheduleSlot,
  deleteScheduleSlot,
  listSchedules,
};
