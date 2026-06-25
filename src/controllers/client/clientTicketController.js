const fs = require('fs');
const { Ticket } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { TICKET_STATUS } = require('../../config/constants');

// GET /api/v1/client/my-tickets?status=upcoming|used|expired|cancelled
const listMyTickets = asyncHandler(async (req, res) => {
  const filter = { client: req.user._id };
  if (req.query.status) filter.status = req.query.status;

  if (req.query.scope === 'upcoming') {
    filter.status = TICKET_STATUS.UPCOMING;
  } else if (req.query.scope === 'past') {
    filter.status = { $in: [TICKET_STATUS.USED, TICKET_STATUS.EXPIRED, TICKET_STATUS.CANCELLED] };
  }

  const tickets = await Ticket.find(filter)
    .sort({ createdAt: -1 })
    .populate('event', 'eventName eventStartDate eventEndDate venue media status')
    .populate('booking', 'bookingId totalAmount currency status');

  return ApiResponse.success(res, 200, 'Tickets fetched', { tickets });
});

// GET /api/v1/client/my-tickets/:ticketId
const getTicketDetails = asyncHandler(async (req, res) => {
  const ticket = await Ticket.findOne({ _id: req.params.ticketId, client: req.user._id })
    .populate('event')
    .populate('booking');
  if (!ticket) throw ApiError.notFound('Ticket not found');

  return ApiResponse.success(res, 200, 'Ticket details fetched', { ticket });
});

// GET /api/v1/client/my-tickets/download/:ticketId
const downloadTicketPdf = asyncHandler(async (req, res) => {
  const ticket = await Ticket.findOne({ _id: req.params.ticketId, client: req.user._id });
  if (!ticket) throw ApiError.notFound('Ticket not found');
  if (!ticket.pdfUrl || !fs.existsSync(ticket.pdfUrl)) {
    throw ApiError.notFound('Ticket PDF not available. Please try again shortly.');
  }

  return res.download(ticket.pdfUrl, `${ticket.ticketNumber}.pdf`);
});

module.exports = { listMyTickets, getTicketDetails, downloadTicketPdf };
