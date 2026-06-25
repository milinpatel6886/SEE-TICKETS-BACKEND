const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/tokenUtils');
const { User, TicketScanner } = require('../models');

const extractToken = (req) => {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.split(' ')[1];
  }
  return null;
};

/**
 * Authenticates standard users (client, organizer, super_admin).
 */
const protect = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw ApiError.unauthorized('No authentication token provided');
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    throw ApiError.unauthorized('Invalid or expired token');
  }

  if (decoded.type !== 'user') {
    throw ApiError.unauthorized('Invalid token type for this resource');
  }

  const user = await User.findById(decoded.id);
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('User account not found or deactivated');
  }

  req.user = user;
  next();
});

/**
 * Authenticates scanner accounts (separate identity space from User).
 */
const protectScanner = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw ApiError.unauthorized('No authentication token provided');
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    throw ApiError.unauthorized('Invalid or expired token');
  }

  if (decoded.type !== 'scanner') {
    throw ApiError.unauthorized('Invalid token type for this resource');
  }

  const scanner = await TicketScanner.findById(decoded.id);
  if (!scanner || !scanner.isActive || !scanner.isActivated) {
    throw ApiError.unauthorized('Scanner account not found or not activated');
  }

  req.scanner = scanner;
  next();
});

/**
 * Restricts access to specific roles. Use after `protect`.
 */
const restrictTo = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    throw ApiError.forbidden('You do not have permission to perform this action');
  }
  next();
};

module.exports = { protect, protectScanner, restrictTo };
