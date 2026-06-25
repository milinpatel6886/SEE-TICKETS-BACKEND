const { Booking } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');

// GET /api/v1/admin/bookings?status=&eventId=&organizerId=&clientId=&from=&to=&page=&limit=
const listAllBookings = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 25;

  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.eventId) filter.event = req.query.eventId;
  if (req.query.clientId) filter.client = req.query.clientId;
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) filter.createdAt.$lte = new Date(req.query.to);
  }

  let query = Booking.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('client', 'name email mobileNumber')
    .populate('event', 'eventName organizer eventStartDate');

  let bookings = await query;

  // organizerId filter applied post-populate since Booking has no direct organizer field
  if (req.query.organizerId) {
    bookings = bookings.filter((b) => b.event && b.event.organizer.toString() === req.query.organizerId);
  }

  const total = await Booking.countDocuments(filter);

  return ApiResponse.success(res, 200, 'Bookings fetched', { bookings }, { page, limit, total, pages: Math.ceil(total / limit) });
});

// GET /api/v1/admin/bookings/:bookingId
const getBookingDetails = asyncHandler(async (req, res) => {
  const booking = await Booking.findOne({ bookingId: req.params.bookingId })
    .populate('client', 'name email mobileNumber')
    .populate({ path: 'event', populate: { path: 'organizer', select: 'name email organizationName' } });
  if (!booking) throw ApiError.notFound('Booking not found');

  return ApiResponse.success(res, 200, 'Booking details fetched', { booking });
});

// GET /api/v1/admin/payments/summary?from=&to=
// Aggregate revenue/payment-status breakdown across the whole platform.
const getPaymentsSummary = asyncHandler(async (req, res) => {
  const match = {};
  if (req.query.from || req.query.to) {
    match.createdAt = {};
    if (req.query.from) match.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) match.createdAt.$lte = new Date(req.query.to);
  }

  const breakdown = await Booking.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalAmount: { $sum: '$totalAmount' },
      },
    },
  ]);

  const paidStats = breakdown.find((b) => b._id === 'paid') || { count: 0, totalAmount: 0 };

  return ApiResponse.success(res, 200, 'Payments summary fetched', {
    breakdown,
    totalCapturedRevenue: paidStats.totalAmount,
    totalPaidBookings: paidStats.count,
  });
});

module.exports = { listAllBookings, getBookingDetails, getPaymentsSummary };
