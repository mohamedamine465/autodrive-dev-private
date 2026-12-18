const prisma = require('../lib/prisma');
const { ApiError } = require('../utils/apiError');
const { verifyToken } = require('../utils/jwt');
const { sanitizeUser } = require('../utils/sanitizeUser');

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiError(
      401,
      'UNAUTHORIZED',
      'Authentification requise. Jeton Bearer manquant.'
    );
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new ApiError(
      401,
      'UNAUTHORIZED',
      'Authentification requise. Jeton Bearer vide.'
    );
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    throw new ApiError(
      401,
      'UNAUTHORIZED',
      'Jeton d’authentification invalide ou expiré.'
    );
  }

  const userId = Number(decoded?.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new ApiError(
      401,
      'UNAUTHORIZED',
      'Jeton d’authentification invalide.'
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new ApiError(
      401,
      'UNAUTHORIZED',
      'Utilisateur introuvable ou session invalide.'
    );
  }

  if (user.isActive === false) {
    throw new ApiError(
      403,
      'ACCOUNT_DISABLED',
      'Ce compte a été désactivé. Veuillez contacter un administrateur.'
    );
  }

  req.user = sanitizeUser(user);
  return next();
}

async function optionalAuthenticate(req, res, next) {
  req.user = null;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next();
  }

  try {
    const decoded = verifyToken(token);
    const userId = Number(decoded?.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
      return next();
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (user && user.isActive) {
      req.user = sanitizeUser(user);
    }
  } catch {
    req.user = null;
  }

  return next();
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Accès refusé : vous ne disposez pas des permissions requises.'
      );
    }
    return next();
  };
}

module.exports = {
  authenticate,
  optionalAuthenticate,
  authorize,
};
