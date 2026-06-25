const logger = require('../utils/logger');
const ApiError = require('../utils/ApiError');

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let { statusCode, message } = err;
  let details = err.details || null;

  if (!err.isOperational) {
    statusCode = 500;

    if (err.name === 'ValidationError') {
      statusCode = 400;
      message = 'Validation failed';
      details = Object.values(err.errors).map((e) => e.message);
    } else if (err.name === 'CastError') {
      statusCode = 400;
      message = `Invalid value for field '${err.path}'`;
    } else if (err.code === 11000) {
      statusCode = 409;
      const field = Object.keys(err.keyValue || {})[0];
      message = field ? `${field} already exists` : 'Duplicate value';
    } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      statusCode = 401;
      message = 'Invalid or expired token';
    } else {
      message = err.message || 'Internal server error';
    }
  }

  if (statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} - ${err.stack || err.message}`);
  } else {
    logger.warn(`${req.method} ${req.originalUrl} - ${message}`);
  }

  const payload = { success: false, message };
  if (details) payload.details = details;
  if (process.env.NODE_ENV !== 'production' && statusCode >= 500) {
    payload.stack = err.stack;
  }

  res.status(statusCode || 500).json(payload);
};

const notFoundHandler = (req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
};

module.exports = { errorHandler, notFoundHandler };
