const { User } = require('../../models');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../../utils/tokenUtils');
const { USER_ROLES } = require('../../config/constants');

const issueTokens = (user) => {
  const payload = { id: user._id.toString(), role: user.role, type: 'user' };
  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);
  return { accessToken, refreshToken };
};

// POST /api/v1/auth/register
const register = asyncHandler(async (req, res) => {
  const { name, email, mobileNumber, password, role, organizationName } = req.body;

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const allowedSelfRoles = [USER_ROLES.CLIENT, USER_ROLES.ORGANIZER];
  const finalRole = allowedSelfRoles.includes(role) ? role : USER_ROLES.CLIENT;

  const user = await User.create({
    name,
    email,
    mobileNumber,
    password,
    role: finalRole,
    organizationName: finalRole === USER_ROLES.ORGANIZER ? organizationName : null,
  });

  const { accessToken, refreshToken } = issueTokens(user);
  user.refreshTokens.push({ token: refreshToken });
  user.lastLoginAt = new Date();
  await user.save();

  return ApiResponse.created(res, 'Account created successfully', {
    user: user.toSafeJSON(),
    accessToken,
    refreshToken,
  });
});

// POST /api/v1/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  if (!user.isActive) {
    throw ApiError.forbidden('This account has been deactivated');
  }

  const { accessToken, refreshToken } = issueTokens(user);
  user.refreshTokens.push({ token: refreshToken });
  user.lastLoginAt = new Date();
  await user.save();

  return ApiResponse.success(res, 200, 'Login successful', {
    user: user.toSafeJSON(),
    accessToken,
    refreshToken,
  });
});

// POST /api/v1/auth/refresh
const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) throw ApiError.badRequest('Refresh token is required');

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  const user = await User.findById(decoded.id);
  if (!user) throw ApiError.unauthorized('User not found');

  const tokenExists = user.refreshTokens.some((t) => t.token === refreshToken);
  if (!tokenExists) throw ApiError.unauthorized('Refresh token has been revoked');

  const { accessToken, refreshToken: newRefreshToken } = issueTokens(user);

  user.refreshTokens = user.refreshTokens.filter((t) => t.token !== refreshToken);
  user.refreshTokens.push({ token: newRefreshToken });
  await user.save();

  return ApiResponse.success(res, 200, 'Token refreshed', {
    accessToken,
    refreshToken: newRefreshToken,
  });
});

// POST /api/v1/auth/logout
const logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) {
    req.user.refreshTokens = req.user.refreshTokens.filter((t) => t.token !== refreshToken);
    await req.user.save();
  }
  return ApiResponse.success(res, 200, 'Logged out successfully');
});

// GET /api/v1/auth/me
const getMe = asyncHandler(async (req, res) => {
  return ApiResponse.success(res, 200, 'Current user fetched', { user: req.user.toSafeJSON() });
});

module.exports = { register, login, refresh, logout, getMe };
