const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { ApiError } = require('../utils/apiError');
const { sanitizeUser } = require('../utils/sanitizeUser');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALL_ROLES = ['CLIENT', 'AGENT', 'ADMIN'];
const STAFF_ROLES = ['AGENT', 'ADMIN'];

async function listUsers(req, res) {
  const { role, isActive, search, page, limit } = req.query;
  const details = [];
  const where = {};

  if (role !== undefined && role !== '') {
    if (!ALL_ROLES.includes(role)) {
      details.push({
        field: 'role',
        message: 'Le filtre role doit être CLIENT, AGENT ou ADMIN.',
      });
    } else {
      where.role = role;
    }
  }

  if (isActive !== undefined && isActive !== '') {
    if (isActive === 'true') {
      where.isActive = true;
    } else if (isActive === 'false') {
      where.isActive = false;
    } else {
      details.push({
        field: 'isActive',
        message: 'Le filtre isActive doit valoir true ou false.',
      });
    }
  }

  if (typeof search === 'string' && search.trim()) {
    const q = search.trim();
    where.OR = [
      { firstName: { contains: q, mode: 'insensitive' } },
      { lastName: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q, mode: 'insensitive' } },
    ];
  }

  let parsedPage = 1;
  if (page !== undefined && page !== '') {
    parsedPage = Number(page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      details.push({
        field: 'page',
        message: 'Le paramètre page doit être un entier supérieur ou égal à 1.',
      });
    }
  }

  let parsedLimit = 10;
  if (limit !== undefined && limit !== '') {
    parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      details.push({
        field: 'limit',
        message: 'Le paramètre limit doit être un entier compris entre 1 et 100.',
      });
    }
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les paramètres de filtrage sont invalides.',
      details
    );
  }

  const skip = (parsedPage - 1) * parsedLimit;

  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      skip,
      take: parsedLimit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / parsedLimit);

  return res.status(200).json({
    data: users.map(sanitizeUser),
    meta: {
      total,
      page: parsedPage,
      limit: parsedLimit,
      totalPages,
    },
  });
}

async function createUser(req, res) {
  const { email, password, firstName, lastName, phone, role } = req.body || {};
  const details = [];

  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
    details.push({
      field: 'email',
      message: 'Une adresse email valide est requise.',
    });
  }

  if (typeof password !== 'string' || password.length < 8) {
    details.push({
      field: 'password',
      message: 'Le mot de passe doit contenir au moins 8 caractères.',
    });
  }

  const trimmedFirstName = typeof firstName === 'string' ? firstName.trim() : '';
  if (!trimmedFirstName) {
    details.push({
      field: 'firstName',
      message: 'Le prénom est requis.',
    });
  }

  const trimmedLastName = typeof lastName === 'string' ? lastName.trim() : '';
  if (!trimmedLastName) {
    details.push({
      field: 'lastName',
      message: 'Le nom est requis.',
    });
  }

  if (!STAFF_ROLES.includes(role)) {
    details.push({
      field: 'role',
      message: 'Le rôle attribué doit être AGENT ou ADMIN.',
    });
  }

  if (phone !== undefined && phone !== null && typeof phone !== 'string') {
    details.push({
      field: 'phone',
      message: 'Le numéro de téléphone doit être une chaîne de caractères.',
    });
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de création du compte sont invalides.',
      details
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (existingUser) {
    throw new ApiError(
      409,
      'EMAIL_ALREADY_EXISTS',
      'Un compte existe déjà avec cette adresse email.'
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const normalizedPhone = typeof phone === 'string' && phone.trim() ? phone.trim() : null;

  let user;
  try {
    user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        firstName: trimmedFirstName,
        lastName: trimmedLastName,
        phone: normalizedPhone,
        role,
        isActive: true,
      },
    });
  } catch (err) {
    if (err && err.code === 'P2002') {
      throw new ApiError(
        409,
        'EMAIL_ALREADY_EXISTS',
        'Un compte existe déjà avec cette adresse email.'
      );
    }
    throw err;
  }

  return res.status(201).json({
    user: sanitizeUser(user),
  });
}

async function updateUser(req, res) {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Identifiant utilisateur invalide.',
      [{ field: 'id', message: 'L’identifiant doit être un entier positif.' }]
    );
  }

  const { role, isActive } = req.body || {};
  const details = [];

  if (role === undefined && isActive === undefined) {
    details.push({
      field: 'body',
      message: 'Au moins un champ parmi role ou isActive est requis.',
    });
  }

  if (role !== undefined && !ALL_ROLES.includes(role)) {
    details.push({
      field: 'role',
      message: 'Le rôle doit être CLIENT, AGENT ou ADMIN.',
    });
  }

  if (isActive !== undefined && typeof isActive !== 'boolean') {
    details.push({
      field: 'isActive',
      message: 'Le champ isActive doit être un booléen.',
    });
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de mise à jour sont invalides.',
      details
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { id: targetId },
  });

  if (!existingUser) {
    throw new ApiError(
      404,
      'USER_NOT_FOUND',
      'Utilisateur introuvable.'
    );
  }

  if (targetId === req.user.id) {
    if (isActive === false || (role !== undefined && role !== 'ADMIN')) {
      throw new ApiError(
        422,
        'CANNOT_MODIFY_OWN_ACCOUNT',
        'Vous ne pouvez pas désactiver votre propre compte ni retirer votre propre rôle administrateur.'
      );
    }
  }

  const updateData = {};
  if (role !== undefined) updateData.role = role;
  if (isActive !== undefined) updateData.isActive = isActive;

  const updatedUser = await prisma.user.update({
    where: { id: targetId },
    data: updateData,
  });

  return res.status(200).json({
    user: sanitizeUser(updatedUser),
  });
}

module.exports = {
  listUsers,
  createUser,
  updateUser,
};
