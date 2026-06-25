const path = require('path');
const { Event } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { USER_ROLES } = require('../../config/constants');

const toPublicUrl = (filePath) => {
  const relative = path.relative(path.join(process.cwd(), process.env.UPLOAD_DIR || 'uploads'), filePath);
  return `/uploads/${relative.split(path.sep).join('/')}`;
};

const ensureOwnership = (event, user) => {
  if (user.role === USER_ROLES.SUPER_ADMIN) return;
  if (event.organizer.toString() !== user._id.toString()) {
    throw ApiError.forbidden('You do not have access to this event');
  }
};

// POST /api/v1/organizer/events/:eventId/media/banner
const uploadHeroBanner = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');
  ensureOwnership(event, req.user);
  if (!req.file) throw ApiError.badRequest('No file uploaded');

  event.media.heroBannerImage = toPublicUrl(req.file.path);
  await event.save();

  return ApiResponse.success(res, 200, 'Hero banner uploaded', { url: event.media.heroBannerImage });
});

// POST /api/v1/organizer/events/:eventId/media/gallery
const uploadGalleryImages = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');
  ensureOwnership(event, req.user);
  if (!req.files || !req.files.length) throw ApiError.badRequest('No files uploaded');

  const urls = req.files.map((f) => toPublicUrl(f.path));
  event.media.galleryImages.push(...urls);
  await event.save();

  return ApiResponse.success(res, 200, 'Gallery images uploaded', { urls });
});

// POST /api/v1/organizer/events/:eventId/media/videos
const uploadPromotionalVideos = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');
  ensureOwnership(event, req.user);
  if (!req.files || !req.files.length) throw ApiError.badRequest('No files uploaded');

  const urls = req.files.map((f) => toPublicUrl(f.path));
  event.media.promotionalVideos.push(...urls);
  await event.save();

  return ApiResponse.success(res, 200, 'Promotional videos uploaded', { urls });
});

// POST /api/v1/organizer/events/:eventId/media/sponsors
const uploadSponsorLogos = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');
  ensureOwnership(event, req.user);
  if (!req.files || !req.files.length) throw ApiError.badRequest('No files uploaded');

  const urls = req.files.map((f) => toPublicUrl(f.path));
  event.media.sponsorLogos.push(...urls);
  await event.save();

  return ApiResponse.success(res, 200, 'Sponsor logos uploaded', { urls });
});

// DELETE /api/v1/organizer/events/:eventId/media/gallery
const removeGalleryImage = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  if (!event) throw ApiError.notFound('Event not found');
  ensureOwnership(event, req.user);

  const { url } = req.body;
  event.media.galleryImages = event.media.galleryImages.filter((img) => img !== url);
  await event.save();

  return ApiResponse.success(res, 200, 'Gallery image removed');
});

module.exports = {
  uploadHeroBanner,
  uploadGalleryImages,
  uploadPromotionalVideos,
  uploadSponsorLogos,
  removeGalleryImage,
  toPublicUrl,
};
