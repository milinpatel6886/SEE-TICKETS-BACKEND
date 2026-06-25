function createApiError(statusCode, message, details = null) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.details = details;
  error.isOperational = true;
  Error.captureStackTrace(error, createApiError);
  return error;
}

function badRequest(message, details = null) {
  return createApiError(400, message, details);
}

function unauthorized(message = 'Unauthorized') {
  return createApiError(401, message);
}

function forbidden(message = 'Forbidden') {
  return createApiError(403, message);
}

function notFound(message = 'Resource not found') {
  return createApiError(404, message);
}

function conflict(message = 'Conflict') {
  return createApiError(409, message);
}

function internal(message = 'Internal server error') {
  return createApiError(500, message);
}

module.exports = {
  createApiError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  internal,
};