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

async function updateMe(req, res) {
  const { firstName, lastName, phone, driverLicenseNumber } = req.body || {};
  const details = [];
  const updateData = {};

  if (firstName !== undefined) {
    const trimmedFirstName = typeof firstName === 'string' ? firstName.trim() : '';
    if (!trimmedFirstName) {
      details.push({
        field: 'firstName',
        message: 'Le prénom ne peut pas être vide.',
      });
    } else {
      updateData.firstName = trimmedFirstName;
    }
  }

  if (lastName !== undefined) {
    const trimmedLastName = typeof lastName === 'string' ? lastName.trim() : '';
    if (!trimmedLastName) {
      details.push({
        field: 'lastName',
        message: 'Le nom ne peut pas être vide.',
      });
    } else {
      updateData.lastName = trimmedLastName;
    }
  }

  if (phone !== undefined) {
    if (phone !== null && typeof phone !== 'string') {
      details.push({
        field: 'phone',
        message: 'Le numéro de téléphone doit être une chaîne de caractères.',
      });
    } else {
      updateData.phone = typeof phone === 'string' && phone.trim() ? phone.trim() : null;
    }
  }

  if (driverLicenseNumber !== undefined) {
    if (driverLicenseNumber !== null && typeof driverLicenseNumber !== 'string') {
      details.push({
        field: 'driverLicenseNumber',
        message: 'Le numéro de permis doit être une chaîne de caractères.',
      });
    } else {
      updateData.driverLicenseNumber =
        typeof driverLicenseNumber === 'string' && driverLicenseNumber.trim()
          ? driverLicenseNumber.trim()
          : null;
    }
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les informations du profil sont invalides.',
      details
    );
  }

  if (Object.keys(updateData).length === 0) {
    return res.status(200).json({
      user: req.user,
    });
  }

  const updatedUser = await prisma.user.update({
    where: { id: req.user.id },
    data: updateData,
  });

  return res.status(200).json({
    user: sanitizeUser(updatedUser),
  });
}

async function updatePassword(req, res) {
  const { currentPassword, newPassword } = req.body || {};

  if (typeof currentPassword !== 'string' || !currentPassword) {
    throw new ApiError(
      400,
      'INVALID_CURRENT_PASSWORD',
      'Le mot de passe actuel est requis et doit être valide.'
    );
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: req.user.id },
  });

  if (!dbUser) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Utilisateur introuvable.');
  }

  const isMatch = await bcrypt.compare(currentPassword, dbUser.passwordHash);
  if (!isMatch) {
    throw new ApiError(
      400,
      'INVALID_CURRENT_PASSWORD',
      'Le mot de passe actuel est incorrect.'
    );
  }

  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Le nouveau mot de passe doit contenir au moins 8 caractères.',
      [
        {
          field: 'newPassword',
          message: 'Le nouveau mot de passe doit contenir au moins 8 caractères.',
        },
      ]
    );
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: req.user.id },
    data: { passwordHash },
  });

  return res.status(200).json({
    message: 'Mot de passe mis à jour avec succès.',
  });
}

module.exports = {
  register,
  login,
  me,
  updateMe,
  updatePassword,
};
