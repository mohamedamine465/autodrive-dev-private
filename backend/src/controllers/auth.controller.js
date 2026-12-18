const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { ApiError } = require('../utils/apiError');
const { signToken } = require('../utils/jwt');
const { sanitizeUser } = require('../utils/sanitizeUser');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function register(req, res) {
  const {
    email,
    password,
    firstName,
    lastName,
    phone,
    driverLicenseNumber,
  } = req.body || {};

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

  if (phone !== undefined && phone !== null && typeof phone !== 'string') {
    details.push({
      field: 'phone',
      message: 'Le numéro de téléphone doit être une chaîne de caractères.',
    });
  }

  if (
    driverLicenseNumber !== undefined &&
    driverLicenseNumber !== null &&
    typeof driverLicenseNumber !== 'string'
  ) {
    details.push({
      field: 'driverLicenseNumber',
      message: 'Le numéro de permis doit être une chaîne de caractères.',
    });
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données d’inscription sont invalides.',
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
  const normalizedLicense =
    typeof driverLicenseNumber === 'string' && driverLicenseNumber.trim()
      ? driverLicenseNumber.trim()
      : null;

  let user;
  try {
    user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        firstName: trimmedFirstName,
        lastName: trimmedLastName,
        phone: normalizedPhone,
        driverLicenseNumber: normalizedLicense,
        role: 'CLIENT',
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

  const token = signToken({ userId: user.id, role: user.role });

  return res.status(201).json({
    token,
    user: sanitizeUser(user),
  });
}

async function login(req, res) {
  const { email, password } = req.body || {};

  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!normalizedEmail || typeof password !== 'string' || !password) {
    throw new ApiError(
      401,
      'INVALID_CREDENTIALS',
      'Adresse email ou mot de passe incorrect.'
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user) {
    throw new ApiError(
      401,
      'INVALID_CREDENTIALS',
      'Adresse email ou mot de passe incorrect.'
    );
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new ApiError(
      401,
      'INVALID_CREDENTIALS',
      'Adresse email ou mot de passe incorrect.'
    );
  }

  if (user.isActive === false) {
    throw new ApiError(
      403,
      'ACCOUNT_DISABLED',
      'Votre compte a été désactivé. Veuillez contacter l’administrateur de l’agence.'
    );
  }

  const token = signToken({ userId: user.id, role: user.role });

  return res.status(200).json({
    token,
    user: sanitizeUser(user),
  });
}

async function me(req, res) {
  return res.status(200).json({
    user: req.user,
  });
}

module.exports = {
  register,
  login,
  me,
};
