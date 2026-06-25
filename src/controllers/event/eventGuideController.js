const { Event, EventGuide } = require('../../models');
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

// POST /api/v1/organizer/events/:eventId/guides
const addGuide = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  const guide = await EventGuide.create({
    event: req.params.eventId,
    title: req.body.title,
    content: req.body.content,
    order: req.body.order || 0,
  });

  return ApiResponse.created(res, 'Event guide added successfully', { guide });
});

// POST /api/v1/organizer/events/:eventId/guides/bulk
const addGuidesBulk = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  if (!Array.isArray(req.body.guides) || !req.body.guides.length) {
    throw ApiError.badRequest('guides array is required');
  }

  const docs = req.body.guides.map((g, idx) => ({ ...g, event: req.params.eventId, order: g.order ?? idx }));
  const guides = await EventGuide.insertMany(docs);

  return ApiResponse.created(res, 'Event guides added successfully', { guides });
});

// PUT /api/v1/organizer/events/:eventId/guides/:guideId
const updateGuide = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  const guide = await EventGuide.findOne({ _id: req.params.guideId, event: req.params.eventId });
  if (!guide) throw ApiError.notFound('Guide not found');

  Object.assign(guide, req.body);
  await guide.save();

  return ApiResponse.success(res, 200, 'Guide updated successfully', { guide });
});

// DELETE /api/v1/organizer/events/:eventId/guides/:guideId
const deleteGuide = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);
  const guide = await EventGuide.findOneAndDelete({ _id: req.params.guideId, event: req.params.eventId });
  if (!guide) throw ApiError.notFound('Guide not found');
  return ApiResponse.success(res, 200, 'Guide removed successfully');
});

// GET /api/v1/events/:eventId/guides (public)
const listGuides = asyncHandler(async (req, res) => {
  const guides = await EventGuide.find({ event: req.params.eventId }).sort({ order: 1 });
  return ApiResponse.success(res, 200, 'Guides fetched', { guides });
});

module.exports = { addGuide, addGuidesBulk, updateGuide, deleteGuide, listGuides };
