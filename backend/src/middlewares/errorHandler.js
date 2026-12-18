const { ApiError, sendError } = require('../utils/apiError');

function notFoundHandler(req, res) {
  return sendError(
    res,
    404,
    'ROUTE_NOT_FOUND',
    `Route introuvable : ${req.method} ${req.originalUrl}`
  );
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof ApiError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err && err.type === 'entity.parse.failed') {
    return sendError(
      res,
      400,
      'INVALID_JSON',
      'Le corps de la requête contient un JSON invalide.'
    );
  }

  console.error('[API Error]', err);
  return sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    'Une erreur interne est survenue sur le serveur.'
  );
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
