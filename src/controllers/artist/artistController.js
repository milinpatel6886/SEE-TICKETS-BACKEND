const { Event, Artist } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { USER_ROLES } = require('../../config/constants');
const { toPublicUrl } = require('../event/eventMediaController');

const ensureOwnership = async (eventId, user) => {
  const event = await Event.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found');
  if (user.role !== USER_ROLES.SUPER_ADMIN && event.organizer.toString() !== user._id.toString()) {
    throw ApiError.forbidden('You do not have access to this event');
  }
  return event;
};

// POST /api/v1/organizer/events/:eventId/artists
const addArtist = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  const artist = await Artist.create({
    event: req.params.eventId,
    artistName: req.body.artistName,
    artistDescription: req.body.artistDescription || '',
    performanceTime: req.body.performanceTime || '',
    performanceDate: req.body.performanceDate || null,
    socialMediaLinks: req.body.socialMediaLinks || {},
    order: req.body.order || 0,
    artistImage: req.file ? toPublicUrl(req.file.path) : null,
  });

  return ApiResponse.created(res, 'Artist added successfully', { artist });
});

// PUT /api/v1/organizer/events/:eventId/artists/:artistId
const updateArtist = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  const artist = await Artist.findOne({ _id: req.params.artistId, event: req.params.eventId });
  if (!artist) throw ApiError.notFound('Artist not found');

  const updates = { ...req.body };
  if (req.file) updates.artistImage = toPublicUrl(req.file.path);

  Object.assign(artist, updates);
  await artist.save();

  return ApiResponse.success(res, 200, 'Artist updated successfully', { artist });
});

// DELETE /api/v1/organizer/events/:eventId/artists/:artistId
const deleteArtist = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);
  const artist = await Artist.findOneAndDelete({ _id: req.params.artistId, event: req.params.eventId });
  if (!artist) throw ApiError.notFound('Artist not found');
  return ApiResponse.success(res, 200, 'Artist removed successfully');
});

// GET /api/v1/events/:eventId/artists (public)
const listArtists = asyncHandler(async (req, res) => {
  const artists = await Artist.find({ event: req.params.eventId }).sort({ order: 1 });
  return ApiResponse.success(res, 200, 'Artists fetched', { artists });
});

module.exports = { addArtist, updateArtist, deleteArtist, listArtists };
