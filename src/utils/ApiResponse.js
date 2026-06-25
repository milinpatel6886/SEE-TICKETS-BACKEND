function success(res, statusCode = 200, message = 'Success', data = null, meta = null) {
  const payload = { success: true, message };
  if (data !== null) payload.data = data;
  if (meta !== null) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

function created(res, message = 'Created successfully', data = null) {
  return success(res, 201, message, data);
}

function error(res, statusCode = 500, message = 'Something went wrong', details = null) {
  const payload = { success: false, message };
  if (details !== null) payload.details = details;
  return res.status(statusCode).json(payload);
}

module.exports = {
  success,
  created,
  error,
};