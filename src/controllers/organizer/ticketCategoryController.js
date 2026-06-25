const { Event, TicketCategory } = require('../../models');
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

// POST /api/v1/organizer/events/:eventId/ticket-categories
const createTicketCategory = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  const category = await TicketCategory.create({
    event: req.params.eventId,
    categoryName: req.body.categoryName,
    description: req.body.description || '',
    price: req.body.price,
    currency: req.body.currency || 'INR',
    quantity: req.body.quantity,
    bookingLimit: req.body.bookingLimit || 10,
    saleStartDate: req.body.saleStartDate,
    saleEndDate: req.body.saleEndDate,
    benefitsIncluded: req.body.benefitsIncluded || [],
  });

  return ApiResponse.created(res, 'Ticket category created successfully', { category });
});

// PUT /api/v1/organizer/events/:eventId/ticket-categories/:categoryId
const updateTicketCategory = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  const category = await TicketCategory.findOne({ _id: req.params.categoryId, event: req.params.eventId });
  if (!category) throw ApiError.notFound('Ticket category not found');

  const restricted = ['quantitySold', 'event'];
  const updates = { ...req.body };
  restricted.forEach((f) => delete updates[f]);

  if (updates.quantity !== undefined && updates.quantity < category.quantitySold) {
    throw ApiError.badRequest('New quantity cannot be less than tickets already sold');
  }

  Object.assign(category, updates);
  await category.save();

  return ApiResponse.success(res, 200, 'Ticket category updated successfully', { category });
});

// DELETE /api/v1/organizer/events/:eventId/ticket-categories/:categoryId
const deleteTicketCategory = asyncHandler(async (req, res) => {
  await ensureOwnership(req.params.eventId, req.user);

  const category = await TicketCategory.findOne({ _id: req.params.categoryId, event: req.params.eventId });
  if (!category) throw ApiError.notFound('Ticket category not found');

  if (category.quantitySold > 0) {
    throw ApiError.badRequest('Cannot delete a ticket category with existing sales. Deactivate it instead.');
  }

  await category.deleteOne();
  return ApiResponse.success(res, 200, 'Ticket category removed successfully');
});

// GET /api/v1/events/:eventId/ticket-categories (public)
const listTicketCategories = asyncHandler(async (req, res) => {
  const categories = await TicketCategory.find({ event: req.params.eventId, isActive: true });
  return ApiResponse.success(res, 200, 'Ticket categories fetched', { categories });
});

module.exports = { createTicketCategory, updateTicketCategory, deleteTicketCategory, listTicketCategories };
