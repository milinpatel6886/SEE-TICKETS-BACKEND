const { Notification } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');

// GET /api/v1/admin/notifications?type=&channel=&status=&recipientEmail=&eventId=&page=&limit=
const listNotifications = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 30;

  const filter = {};
  if (req.query.type) filter.type = req.query.type;
  if (req.query.channel) filter.channel = req.query.channel;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.eventId) filter.relatedEvent = req.query.eventId;
  if (req.query.recipientEmail) filter.recipientEmail = new RegExp(req.query.recipientEmail, 'i');

  const [notifications, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('relatedEvent', 'eventName')
      .populate('recipientUser', 'name email role'),
    Notification.countDocuments(filter),
  ]);

  return ApiResponse.success(
    res,
    200,
    'Notification logs fetched',
    { notifications },
    { page, limit, total, pages: Math.ceil(total / limit) }
  );
});

// GET /api/v1/admin/notifications/:notificationId
const getNotificationDetails = asyncHandler(async (req, res) => {
  const notification = await Notification.findById(req.params.notificationId)
    .populate('relatedEvent', 'eventName')
    .populate('relatedBooking', 'bookingId totalAmount')
    .populate('relatedTicket', 'ticketNumber')
    .populate('recipientUser', 'name email role');
  if (!notification) throw ApiError.notFound('Notification log not found');

  return ApiResponse.success(res, 200, 'Notification details fetched', { notification });
});

// GET /api/v1/admin/notifications/stats/summary
// Quick counts by status/channel — useful for spotting delivery problems (e.g. SMTP misconfigured).
const getNotificationStats = asyncHandler(async (req, res) => {
  const byStatus = await Notification.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const byChannel = await Notification.aggregate([{ $group: { _id: '$channel', count: { $sum: 1 } } }]);
  const byType = await Notification.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]);

  return ApiResponse.success(res, 200, 'Notification stats fetched', { byStatus, byChannel, byType });
});

module.exports = { listNotifications, getNotificationDetails, getNotificationStats };
