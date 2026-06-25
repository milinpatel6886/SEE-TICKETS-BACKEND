const mongoose = require('mongoose');
const { User, Event, Booking, Ticket, ScanLog } = require('../../models');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { USER_ROLES, EVENT_STATUS, BOOKING_STATUS } = require('../../config/constants');

// GET /api/v1/admin/analytics/overview
// High-level platform-wide totals for a dashboard landing page.
const getOverview = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    totalOrganizers,
    totalClients,
    activeUsers,
    totalEvents,
    publishedEvents,
    completedEvents,
    cancelledEvents,
    totalBookings,
    paidBookings,
    revenueAgg,
    totalTicketsIssued,
    totalEntries,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ role: USER_ROLES.ORGANIZER }),
    User.countDocuments({ role: USER_ROLES.CLIENT }),
    User.countDocuments({ isActive: true }),
    Event.countDocuments({}),
    Event.countDocuments({ status: EVENT_STATUS.PUBLISHED }),
    Event.countDocuments({ status: EVENT_STATUS.COMPLETED }),
    Event.countDocuments({ status: EVENT_STATUS.CANCELLED }),
    Booking.countDocuments({}),
    Booking.countDocuments({ status: BOOKING_STATUS.PAID }),
    Booking.aggregate([{ $match: { status: BOOKING_STATUS.PAID } }, { $group: { _id: null, total: { $sum: '$totalAmount' } } }]),
    Ticket.countDocuments({}),
    ScanLog.countDocuments({ entryStatus: 'valid' }),
  ]);

  return ApiResponse.success(res, 200, 'Platform overview fetched', {
    users: { total: totalUsers, organizers: totalOrganizers, clients: totalClients, active: activeUsers },
    events: { total: totalEvents, published: publishedEvents, completed: completedEvents, cancelled: cancelledEvents },
    bookings: { total: totalBookings, paid: paidBookings },
    revenue: { totalCaptured: revenueAgg[0]?.total || 0, currency: 'INR' },
    tickets: { totalIssued: totalTicketsIssued, totalEntries },
  });
});

// GET /api/v1/admin/analytics/revenue-trend?days=30
// Daily revenue + booking count for the last N days, for a chart.
const getRevenueTrend = asyncHandler(async (req, res) => {
  const days = parseInt(req.query.days, 10) || 30;
  const since = new Date();
  since.setDate(since.getDate() - days);

  const trend = await Booking.aggregate([
    { $match: { status: BOOKING_STATUS.PAID, paidAt: { $gte: since } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } },
        revenue: { $sum: '$totalAmount' },
        bookings: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  return ApiResponse.success(res, 200, 'Revenue trend fetched', { trend });
});

// GET /api/v1/admin/analytics/top-organizers?limit=10
const getTopOrganizers = asyncHandler(async (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 10;

  const results = await Event.aggregate([
    {
      $group: {
        _id: '$organizer',
        totalEvents: { $sum: 1 },
        totalRevenue: { $sum: '$totalRevenue' },
        totalTicketsSold: { $sum: '$totalTicketsSold' },
      },
    },
    { $sort: { totalRevenue: -1 } },
    { $limit: limit },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'organizer',
      },
    },
    { $unwind: '$organizer' },
    {
      $project: {
        organizerId: '$_id',
        name: '$organizer.name',
        email: '$organizer.email',
        organizationName: '$organizer.organizationName',
        totalEvents: 1,
        totalRevenue: 1,
        totalTicketsSold: 1,
      },
    },
  ]);

  return ApiResponse.success(res, 200, 'Top organizers fetched', { organizers: results });
});

// GET /api/v1/admin/analytics/top-events?limit=10
const getTopEvents = asyncHandler(async (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 10;

  const events = await Event.find({})
    .sort({ totalRevenue: -1 })
    .limit(limit)
    .select('eventName totalRevenue totalTicketsSold status eventStartDate')
    .populate('organizer', 'name organizationName');

  return ApiResponse.success(res, 200, 'Top events fetched', { events });
});

// GET /api/v1/admin/analytics/category-breakdown
// Distribution of events/revenue across event categories platform-wide.
const getCategoryBreakdown = asyncHandler(async (req, res) => {
  const breakdown = await Event.aggregate([
    {
      $group: {
        _id: '$category',
        eventCount: { $sum: 1 },
        totalRevenue: { $sum: '$totalRevenue' },
        totalTicketsSold: { $sum: '$totalTicketsSold' },
      },
    },
    { $sort: { totalRevenue: -1 } },
  ]);

  return ApiResponse.success(res, 200, 'Category breakdown fetched', { breakdown });
});

module.exports = { getOverview, getRevenueTrend, getTopOrganizers, getTopEvents, getCategoryBreakdown };
