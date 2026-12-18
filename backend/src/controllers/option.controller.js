const prisma = require('../lib/prisma');
const { ApiError } = require('../utils/apiError');

const PRICING_TYPES = ['PER_DAY', 'FIXED'];

function serializeOption(option) {
  if (!option) return null;
  return {
    ...option,
    price: Number(option.price),
  };
}

function parseOptionId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Identifiant d’option invalide.',
      [{ field: 'id', message: 'L’identifiant doit être un entier positif.' }]
    );
  }
  return id;
}

async function listOptions(req, res) {
  const isAdmin = req.user?.role === 'ADMIN';
  const includeInactive = isAdmin && req.query.includeInactive === 'true';

  const options = await prisma.option.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: { id: 'asc' },
  });

  return res.status(200).json({
    data: options.map(serializeOption),
  });
}

async function createOption(req, res) {
  const { name, description, price, pricingType, isActive } = req.body || {};
  const details = [];

  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName) {
    details.push({ field: 'name', message: 'Le nom de l’option est requis.' });
  }

  if (description !== undefined && description !== null && typeof description !== 'string') {
    details.push({ field: 'description', message: 'La description doit être une chaîne de caractères.' });
  }

  const parsedPrice = Number(price);
  if (price === undefined || price === null || price === '' || Number.isNaN(parsedPrice) || parsedPrice < 0) {
    details.push({ field: 'price', message: 'Le tarif de l’option doit être un nombre supérieur ou égal à 0.' });
  }

  const resolvedPricingType = pricingType !== undefined ? pricingType : 'PER_DAY';
  if (!PRICING_TYPES.includes(resolvedPricingType)) {
    details.push({
      field: 'pricingType',
      message: 'Le type de tarification doit être PER_DAY ou FIXED.',
    });
  }

  let resolvedIsActive = true;
  if (isActive !== undefined) {
    if (typeof isActive !== 'boolean') {
      details.push({ field: 'isActive', message: 'Le champ isActive doit être un booléen.' });
    } else {
      resolvedIsActive = isActive;
    }
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de l’option sont invalides.',
      details
    );
  }

  const existing = await prisma.option.findFirst({
    where: {
      name: { equals: trimmedName, mode: 'insensitive' },
    },
  });

  if (existing) {
    throw new ApiError(
      409,
      'OPTION_ALREADY_EXISTS',
      'Une option portant ce nom existe déjà.'
    );
  }

  let created;
  try {
    created = await prisma.option.create({
      data: {
        name: trimmedName,
        description:
          typeof description === 'string' && description.trim() ? description.trim() : null,
        price: parsedPrice,
        pricingType: resolvedPricingType,
        isActive: resolvedIsActive,
      },
    });
  } catch (err) {
    if (err && err.code === 'P2002') {
      throw new ApiError(
        409,
        'OPTION_ALREADY_EXISTS',
        'Une option portant ce nom existe déjà.'
      );
    }
    throw err;
  }

  return res.status(201).json(serializeOption(created));
}

async function updateOption(req, res) {
  const optionId = parseOptionId(req.params.id);

  const existingOption = await prisma.option.findUnique({
    where: { id: optionId },
  });

  if (!existingOption) {
    throw new ApiError(
      404,
      'OPTION_NOT_FOUND',
      'Option de location introuvable.'
    );
  }

  const { name, description, price, pricingType, isActive } = req.body || {};
  const details = [];
  const updateData = {};

  if (name !== undefined) {
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (!trimmedName) {
      details.push({ field: 'name', message: 'Le nom de l’option ne peut pas être vide.' });
    } else {
      updateData.name = trimmedName;
    }
  }

  if (description !== undefined) {
    if (description !== null && typeof description !== 'string') {
      details.push({ field: 'description', message: 'La description doit être une chaîne de caractères.' });
    } else {
      updateData.description =
        typeof description === 'string' && description.trim() ? description.trim() : null;
    }
  }

  if (price !== undefined) {
    const parsedPrice = Number(price);
    if (price === null || price === '' || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      details.push({ field: 'price', message: 'Le tarif doit être un nombre supérieur ou égal à 0.' });
    } else {
      updateData.price = parsedPrice;
    }
  }

  if (pricingType !== undefined) {
    if (!PRICING_TYPES.includes(pricingType)) {
      details.push({
        field: 'pricingType',
        message: 'Le type de tarification doit être PER_DAY ou FIXED.',
      });
    } else {
      updateData.pricingType = pricingType;
    }
  }

  if (isActive !== undefined) {
    if (typeof isActive !== 'boolean') {
      details.push({ field: 'isActive', message: 'Le champ isActive doit être un booléen.' });
    } else {
      updateData.isActive = isActive;
    }
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de mise à jour de l’option sont invalides.',
      details
    );
  }

  if (Object.keys(updateData).length === 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Aucun champ à mettre à jour n’a été fourni.'
    );
  }

  if (updateData.name && updateData.name.toLowerCase() !== existingOption.name.toLowerCase()) {
    const duplicate = await prisma.option.findFirst({
      where: {
        id: { not: optionId },
        name: { equals: updateData.name, mode: 'insensitive' },
      },
    });
    if (duplicate) {
      throw new ApiError(
        409,
        'OPTION_ALREADY_EXISTS',
        'Une autre option portant ce nom existe déjà.'
      );
    }
  }

  let updated;
  try {
    updated = await prisma.option.update({
      where: { id: optionId },
      data: updateData,
    });
  } catch (err) {
    if (err && err.code === 'P2002') {
      throw new ApiError(
        409,
        'OPTION_ALREADY_EXISTS',
        'Une autre option portant ce nom existe déjà.'
      );
    }
    throw err;
  }

  return res.status(200).json(serializeOption(updated));
}

module.exports = {
  serializeOption,
  listOptions,
  createOption,
  updateOption,
};
