const { User, Event, Booking } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { USER_ROLES } = require('../../config/constants');

// GET /api/v1/admin/users?role=&search=&isActive=&page=&limit=
const listUsers = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;

  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';
  if (req.query.search) {
    const re = new RegExp(req.query.search, 'i');
    filter.$or = [{ name: re }, { email: re }, { mobileNumber: re }, { organizationName: re }];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  return ApiResponse.success(
    res,
    200,
    'Users fetched',
    { users: users.map((u) => u.toSafeJSON()) },
    { page, limit, total, pages: Math.ceil(total / limit) }
  );
});

// GET /api/v1/admin/users/:userId
const getUserDetails = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId);
  if (!user) throw ApiError.notFound('User not found');

  let extra = {};
  if (user.role === USER_ROLES.ORGANIZER) {
    const [eventCount, totalRevenue] = await Promise.all([
      Event.countDocuments({ organizer: user._id }),
      Event.aggregate([
        { $match: { organizer: user._id } },
        { $group: { _id: null, total: { $sum: '$totalRevenue' } } },
      ]),
    ]);
    extra = { eventCount, totalRevenue: totalRevenue[0]?.total || 0 };
  } else if (user.role === USER_ROLES.CLIENT) {
    const bookingCount = await Booking.countDocuments({ client: user._id, status: 'paid' });
    extra = { bookingCount };
  }

  return ApiResponse.success(res, 200, 'User details fetched', { user: user.toSafeJSON(), ...extra });
});

// PATCH /api/v1/admin/users/:userId/deactivate
const deactivateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === USER_ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('Cannot deactivate a super admin account');
  }

  user.isActive = false;
  user.deactivatedAt = new Date();
  user.deactivatedReason = req.body.reason || 'No reason provided';
  user.refreshTokens = []; // force logout everywhere
  await user.save();

  return ApiResponse.success(res, 200, 'User deactivated successfully', { user: user.toSafeJSON() });
});

// PATCH /api/v1/admin/users/:userId/reactivate
const reactivateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId);
  if (!user) throw ApiError.notFound('User not found');

  user.isActive = true;
  user.deactivatedAt = null;
  user.deactivatedReason = null;
  await user.save();

  return ApiResponse.success(res, 200, 'User reactivated successfully', { user: user.toSafeJSON() });
});

// PATCH /api/v1/admin/users/:userId/role
const changeUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!Object.values(USER_ROLES).includes(role)) {
    throw ApiError.badRequest('Invalid role');
  }

  const user = await User.findById(req.params.userId);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === USER_ROLES.SUPER_ADMIN && role !== USER_ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('Cannot demote a super admin via this endpoint');
  }

  user.role = role;
  if (role === USER_ROLES.ORGANIZER && !user.organizationName) {
    user.organizationName = req.body.organizationName || `${user.name}'s Organization`;
  }
  await user.save();

  return ApiResponse.success(res, 200, 'User role updated successfully', { user: user.toSafeJSON() });
});

// DELETE /api/v1/admin/users/:userId
const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === USER_ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('Cannot delete a super admin account');
  }

  const hasEvents = await Event.exists({ organizer: user._id });
  const hasBookings = await Booking.exists({ client: user._id });
  if (hasEvents || hasBookings) {
    throw ApiError.badRequest(
      'Cannot permanently delete a user with existing events or bookings. Deactivate the account instead to preserve historical records.'
    );
  }

  await user.deleteOne();
  return ApiResponse.success(res, 200, 'User deleted successfully');
});

module.exports = { listUsers, getUserDetails, deactivateUser, reactivateUser, changeUserRole, deleteUser };
