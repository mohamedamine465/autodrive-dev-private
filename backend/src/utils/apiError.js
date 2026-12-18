class ApiError extends Error {
  constructor(statusCode, code, message, details = []) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = Array.isArray(details) ? details : [];
  }
}

function sendError(res, statusCode, code, message, details = []) {
  return res.status(statusCode).json({
    error: {
      code,
      message,
      details: Array.isArray(details) ? details : [],
    },
  });
}

module.exports = {
  ApiError,
  sendError,
};
