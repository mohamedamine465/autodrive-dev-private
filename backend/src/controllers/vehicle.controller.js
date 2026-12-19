const prisma = require('../lib/prisma');
const { ApiError } = require('../utils/apiError');
const { parseUtcDate, formatDateOnly, diffDaysUtc } = require('../utils/dateUtils');

const CATEGORIES = ['CITADINE', 'BERLINE', 'SUV', 'UTILITAIRE', 'LUXE'];
const FUEL_TYPES = ['ESSENCE', 'DIESEL', 'HYBRIDE', 'ELECTRIQUE'];
const TRANSMISSIONS = ['MANUELLE', 'AUTOMATIQUE'];
const VEHICLE_STATUSES = ['DISPONIBLE', 'LOUE', 'MAINTENANCE', 'ARCHIVE'];
const IMAGE_URL_REGEX = /^(\/images\/\S+|https?:\/\/\S+)$/i;

function isValidImageUrl(value) {
  return IMAGE_URL_REGEX.test(value);
}
const ACTIVE_RESERVATION_STATUSES = ['EN_ATTENTE', 'CONFIRMEE', 'EN_COURS'];
const BLOCKING_MAINTENANCE_STATUSES = ['PLANIFIEE', 'EN_COURS'];

const SORT_MAP = {
  'dailyPrice:asc': { dailyPrice: 'asc' },
  'dailyPrice:desc': { dailyPrice: 'desc' },
  'year:desc': { year: 'desc' },
  'createdAt:desc': { createdAt: 'desc' },
};

function serializeVehicle(vehicle) {
  if (!vehicle) return null;
  return {
    ...vehicle,
    dailyPrice: Number(vehicle.dailyPrice),
  };
}

function parseVehicleId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Identifiant de véhicule invalide.',
      [{ field: 'id', message: 'L’identifiant du véhicule doit être un entier positif.' }]
    );
  }
  return id;
}

async function listVehicles(req, res) {
  const {
    startDate,
    endDate,
    category,
    fuelType,
    transmission,
    minPrice,
    maxPrice,
    seats,
    search,
    status,
    sort,
    page,
    limit,
  } = req.query;

  const details = [];
  const andConditions = [];
  const isAdmin = req.user?.role === 'ADMIN';

  if (!isAdmin) {
    andConditions.push({ status: { not: 'ARCHIVE' } });
  }

  const hasStart = startDate !== undefined && startDate !== '';
  const hasEnd = endDate !== undefined && endDate !== '';

  if (hasStart !== hasEnd) {
    details.push({
      field: hasStart ? 'endDate' : 'startDate',
      message: 'Les paramètres startDate et endDate doivent être fournis ensemble.',
    });
  } else if (hasStart && hasEnd) {
    const parsedStart = parseUtcDate(startDate);
    const parsedEnd = parseUtcDate(endDate);

    if (!parsedStart) {
      details.push({
        field: 'startDate',
        message: 'La date de début doit être au format YYYY-MM-DD valide.',
      });
    }
    if (!parsedEnd) {
      details.push({
        field: 'endDate',
        message: 'La date de fin doit être au format YYYY-MM-DD valide.',
      });
    }
    if (parsedStart && parsedEnd && diffDaysUtc(parsedStart, parsedEnd) < 1) {
      details.push({
        field: 'endDate',
        message: 'La date de fin doit être strictement postérieure à la date de début.',
      });
    }

    if (parsedStart && parsedEnd && diffDaysUtc(parsedStart, parsedEnd) >= 1) {
      andConditions.push({
        reservations: {
          none: {
            status: { in: ACTIVE_RESERVATION_STATUSES },
            startDate: { lte: parsedEnd },
            endDate: { gte: parsedStart },
          },
        },
      });
      andConditions.push({
        maintenances: {
          none: {
            status: { in: BLOCKING_MAINTENANCE_STATUSES },
            startDate: { not: null, lte: parsedEnd },
            endDate: { not: null, gte: parsedStart },
          },
        },
      });
    }
  }

  if (category !== undefined && category !== '') {
    if (!CATEGORIES.includes(category)) {
      details.push({
        field: 'category',
        message: `La catégorie doit être l’une des valeurs : ${CATEGORIES.join(', ')}.`,
      });
    } else {
      andConditions.push({ category });
    }
  }

  if (fuelType !== undefined && fuelType !== '') {
    if (!FUEL_TYPES.includes(fuelType)) {
      details.push({
        field: 'fuelType',
        message: `Le carburant doit être l’une des valeurs : ${FUEL_TYPES.join(', ')}.`,
      });
    } else {
      andConditions.push({ fuelType });
    }
  }

  if (transmission !== undefined && transmission !== '') {
    if (!TRANSMISSIONS.includes(transmission)) {
      details.push({
        field: 'transmission',
        message: `La transmission doit être l’une des valeurs : ${TRANSMISSIONS.join(', ')}.`,
      });
    } else {
      andConditions.push({ transmission });
    }
  }

  let parsedMinPrice = null;
  if (minPrice !== undefined && minPrice !== '') {
    parsedMinPrice = Number(minPrice);
    if (Number.isNaN(parsedMinPrice) || parsedMinPrice < 0) {
      details.push({
        field: 'minPrice',
        message: 'Le prix minimum doit être un nombre positif ou nul.',
      });
    }
  }

  let parsedMaxPrice = null;
  if (maxPrice !== undefined && maxPrice !== '') {
    parsedMaxPrice = Number(maxPrice);
    if (Number.isNaN(parsedMaxPrice) || parsedMaxPrice < 0) {
      details.push({
        field: 'maxPrice',
        message: 'Le prix maximum doit être un nombre positif ou nul.',
      });
    }
  }

  if (
    parsedMinPrice !== null &&
    !Number.isNaN(parsedMinPrice) &&
    parsedMaxPrice !== null &&
    !Number.isNaN(parsedMaxPrice) &&
    parsedMaxPrice < parsedMinPrice
  ) {
    details.push({
      field: 'maxPrice',
      message: 'Le prix maximum doit être supérieur ou égal au prix minimum.',
    });
  } else {
    if (parsedMinPrice !== null && !Number.isNaN(parsedMinPrice) && parsedMinPrice >= 0) {
      andConditions.push({ dailyPrice: { gte: parsedMinPrice } });
    }
    if (parsedMaxPrice !== null && !Number.isNaN(parsedMaxPrice) && parsedMaxPrice >= 0) {
      andConditions.push({ dailyPrice: { lte: parsedMaxPrice } });
    }
  }

  if (seats !== undefined && seats !== '') {
    const parsedSeats = Number(seats);
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      details.push({
        field: 'seats',
        message: 'Le nombre de places doit être un entier positif.',
      });
    } else {
      andConditions.push({ seats: { gte: parsedSeats } });
    }
  }

  if (typeof search === 'string' && search.trim()) {
    const q = search.trim();
    andConditions.push({
      OR: [
        { brand: { contains: q, mode: 'insensitive' } },
        { model: { contains: q, mode: 'insensitive' } },
        { plateNumber: { contains: q, mode: 'insensitive' } },
      ],
    });
  }

  if (status !== undefined && status !== '') {
    if (!VEHICLE_STATUSES.includes(status)) {
      details.push({
        field: 'status',
        message: `Le statut doit être l’une des valeurs : ${VEHICLE_STATUSES.join(', ')}.`,
      });
    } else {
      andConditions.push({ status });
    }
  }

  let orderBy = { createdAt: 'desc' };
  if (sort !== undefined && sort !== '') {
    if (!SORT_MAP[sort]) {
      details.push({
        field: 'sort',
        message: 'Tri invalide. Valeurs acceptées : dailyPrice:asc, dailyPrice:desc, year:desc, createdAt:desc.',
      });
    } else {
      orderBy = SORT_MAP[sort];
    }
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

  let parsedLimit = 12;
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
      'Les paramètres de recherche du catalogue sont invalides.',
      details
    );
  }

  const where = andConditions.length > 0 ? { AND: andConditions } : {};
  const skip = (parsedPage - 1) * parsedLimit;

  const [vehicles, total] = await prisma.$transaction([
    prisma.vehicle.findMany({
      where,
      skip,
      take: parsedLimit,
      orderBy,
    }),
    prisma.vehicle.count({ where }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / parsedLimit);

  return res.status(200).json({
    data: vehicles.map(serializeVehicle),
    meta: {
      total,
      page: parsedPage,
      limit: parsedLimit,
      totalPages,
    },
  });
}

async function getVehicleById(req, res) {
  const vehicleId = parseVehicleId(req.params.id);
  const isAdmin = req.user?.role === 'ADMIN';

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
  });

  if (!vehicle || (vehicle.status === 'ARCHIVE' && !isAdmin)) {
    throw new ApiError(
      404,
      'VEHICLE_NOT_FOUND',
      'Véhicule introuvable.'
    );
  }

  return res.status(200).json(serializeVehicle(vehicle));
}

async function getVehicleAvailability(req, res) {
  const vehicleId = parseVehicleId(req.params.id);
  const isAdmin = req.user?.role === 'ADMIN';

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
  });

  if (!vehicle || (vehicle.status === 'ARCHIVE' && !isAdmin)) {
    throw new ApiError(
      404,
      'VEHICLE_NOT_FOUND',
      'Véhicule introuvable.'
    );
  }

  const { startDate, endDate } = req.query;
  const hasStart = startDate !== undefined && startDate !== '';
  const hasEnd = endDate !== undefined && endDate !== '';

  let parsedStart = null;
  let parsedEnd = null;
  let daysCount = null;

  if (hasStart !== hasEnd) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les paramètres startDate et endDate doivent être fournis ensemble.',
      [
        {
          field: hasStart ? 'endDate' : 'startDate',
          message: 'Les deux dates de début et de fin sont requises.',
        },
      ]
    );
  }

  if (hasStart && hasEnd) {
    parsedStart = parseUtcDate(startDate);
    parsedEnd = parseUtcDate(endDate);
    const details = [];

    if (!parsedStart) {
      details.push({
        field: 'startDate',
        message: 'La date de début doit être au format YYYY-MM-DD valide.',
      });
    }
    if (!parsedEnd) {
      details.push({
        field: 'endDate',
        message: 'La date de fin doit être au format YYYY-MM-DD valide.',
      });
    }
    if (parsedStart && parsedEnd) {
      daysCount = diffDaysUtc(parsedStart, parsedEnd);
      if (daysCount < 1) {
        details.push({
          field: 'endDate',
          message: 'La date de fin doit être strictement postérieure à la date de début.',
        });
      }
    }

    if (details.length > 0) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Les dates demandées sont invalides.',
        details
      );
    }
  }

  const [reservations, maintenances] = await Promise.all([
    prisma.reservation.findMany({
      where: {
        vehicleId,
        status: { in: ACTIVE_RESERVATION_STATUSES },
      },
      select: {
        startDate: true,
        endDate: true,
      },
      orderBy: { startDate: 'asc' },
    }),
    prisma.maintenance.findMany({
      where: {
        vehicleId,
        status: { in: BLOCKING_MAINTENANCE_STATUSES },
        startDate: { not: null },
        endDate: { not: null },
      },
      select: {
        startDate: true,
        endDate: true,
      },
      orderBy: { startDate: 'asc' },
    }),
  ]);

  const blockedRanges = [
    ...reservations.map((r) => ({
      startDate: formatDateOnly(r.startDate),
      endDate: formatDateOnly(r.endDate),
      reason: 'RESERVATION',
    })),
    ...maintenances.map((m) => ({
      startDate: formatDateOnly(m.startDate),
      endDate: formatDateOnly(m.endDate),
      reason: 'MAINTENANCE',
    })),
  ].sort((a, b) => a.startDate.localeCompare(b.startDate));

  const dailyPrice = Number(vehicle.dailyPrice);
  let available = vehicle.status !== 'ARCHIVE';
  let estimatedVehiclePrice = null;

  if (parsedStart && parsedEnd && daysCount >= 1) {
    const reqStartStr = formatDateOnly(parsedStart);
    const reqEndStr = formatDateOnly(parsedEnd);
    const hasConflict = blockedRanges.some(
      (range) => range.startDate <= reqEndStr && range.endDate >= reqStartStr
    );
    available = vehicle.status !== 'ARCHIVE' && !hasConflict;
    estimatedVehiclePrice = Number((daysCount * dailyPrice).toFixed(2));
  }

  return res.status(200).json({
    vehicleId: vehicle.id,
    available,
    daysCount,
    estimatedVehiclePrice,
    blockedRanges,
  });
}

async function createVehicle(req, res) {
  const {
    brand,
    model,
    year,
    plateNumber,
    category,
    fuelType,
    transmission,
    seats,
    dailyPrice,
    mileage,
    imageUrl,
    description,
    status,
  } = req.body || {};

  const details = [];

  const trimmedBrand = typeof brand === 'string' ? brand.trim() : '';
  if (!trimmedBrand) {
    details.push({ field: 'brand', message: 'La marque du véhicule est requise.' });
  }

  const trimmedModel = typeof model === 'string' ? model.trim() : '';
  if (!trimmedModel) {
    details.push({ field: 'model', message: 'Le modèle du véhicule est requis.' });
  }

  const parsedYear = Number(year);
  if (!Number.isInteger(parsedYear) || parsedYear < 1990 || parsedYear > 2100) {
    details.push({ field: 'year', message: 'L’année doit être un entier valide (1990-2100).' });
  }

  const normalizedPlate = typeof plateNumber === 'string' ? plateNumber.trim().toUpperCase() : '';
  if (!normalizedPlate) {
    details.push({ field: 'plateNumber', message: 'L’immatriculation est requise.' });
  }

  if (!CATEGORIES.includes(category)) {
    details.push({
      field: 'category',
      message: `La catégorie doit être l’une des valeurs : ${CATEGORIES.join(', ')}.`,
    });
  }

  if (!FUEL_TYPES.includes(fuelType)) {
    details.push({
      field: 'fuelType',
      message: `Le carburant doit être l’une des valeurs : ${FUEL_TYPES.join(', ')}.`,
    });
  }

  if (!TRANSMISSIONS.includes(transmission)) {
    details.push({
      field: 'transmission',
      message: `La transmission doit être l’une des valeurs : ${TRANSMISSIONS.join(', ')}.`,
    });
  }

  let parsedSeats = 5;
  if (seats !== undefined && seats !== null && seats !== '') {
    parsedSeats = Number(seats);
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      details.push({ field: 'seats', message: 'Le nombre de places doit être un entier positif.' });
    }
  }

  const parsedDailyPrice = Number(dailyPrice);
  if (dailyPrice === undefined || dailyPrice === null || dailyPrice === '' || Number.isNaN(parsedDailyPrice) || parsedDailyPrice <= 0) {
    details.push({ field: 'dailyPrice', message: 'Le tarif journalier doit être supérieur à 0.' });
  }

  let parsedMileage = 0;
  if (mileage !== undefined && mileage !== null && mileage !== '') {
    parsedMileage = Number(mileage);
    if (!Number.isInteger(parsedMileage) || parsedMileage < 0) {
      details.push({ field: 'mileage', message: 'Le kilométrage doit être un entier supérieur ou égal à 0.' });
    }
  }

  if (imageUrl !== undefined && imageUrl !== null) {
    if (typeof imageUrl !== 'string') {
      details.push({ field: 'imageUrl', message: 'L’URL de l’image doit être une chaîne de caractères.' });
    } else if (imageUrl.trim() && !isValidImageUrl(imageUrl.trim())) {
      details.push({
        field: 'imageUrl',
        message: 'L’URL de l’image doit commencer par http://, https:// ou /images/.',
      });
    }
  }

  if (description !== undefined && description !== null && typeof description !== 'string') {
    details.push({ field: 'description', message: 'La description doit être une chaîne de caractères.' });
  }

  let resolvedStatus = 'DISPONIBLE';
  if (status !== undefined && status !== null && status !== '') {
    if (!VEHICLE_STATUSES.includes(status)) {
      details.push({
        field: 'status',
        message: `Le statut doit être l’une des valeurs : ${VEHICLE_STATUSES.join(', ')}.`,
      });
    } else {
      resolvedStatus = status;
    }
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données du véhicule sont invalides.',
      details
    );
  }

  const existingPlate = await prisma.vehicle.findUnique({
    where: { plateNumber: normalizedPlate },
  });

  if (existingPlate) {
    throw new ApiError(
      409,
      'PLATE_ALREADY_EXISTS',
      'Un véhicule possède déjà cette plaque d’immatriculation.'
    );
  }

  let vehicle;
  try {
    vehicle = await prisma.vehicle.create({
      data: {
        brand: trimmedBrand,
        model: trimmedModel,
        year: parsedYear,
        plateNumber: normalizedPlate,
        category,
        fuelType,
        transmission,
        seats: parsedSeats,
        dailyPrice: parsedDailyPrice,
        mileage: parsedMileage,
        status: resolvedStatus,
        imageUrl: typeof imageUrl === 'string' && imageUrl.trim() ? imageUrl.trim() : null,
        description: typeof description === 'string' && description.trim() ? description.trim() : null,
      },
    });
  } catch (err) {
    if (err && err.code === 'P2002') {
      throw new ApiError(
        409,
        'PLATE_ALREADY_EXISTS',
        'Un véhicule possède déjà cette plaque d’immatriculation.'
      );
    }
    throw err;
  }

  return res.status(201).json(serializeVehicle(vehicle));
}

async function updateVehicle(req, res) {
  const vehicleId = parseVehicleId(req.params.id);

  const existingVehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
  });

  if (!existingVehicle) {
    throw new ApiError(
      404,
      'VEHICLE_NOT_FOUND',
      'Véhicule introuvable.'
    );
  }

  const {
    brand,
    model,
    year,
    plateNumber,
    category,
    fuelType,
    transmission,
    seats,
    dailyPrice,
    mileage,
    imageUrl,
    description,
    status,
  } = req.body || {};

  const details = [];
  const updateData = {};

  if (brand !== undefined) {
    const trimmed = typeof brand === 'string' ? brand.trim() : '';
    if (!trimmed) details.push({ field: 'brand', message: 'La marque ne peut pas être vide.' });
    else updateData.brand = trimmed;
  }

  if (model !== undefined) {
    const trimmed = typeof model === 'string' ? model.trim() : '';
    if (!trimmed) details.push({ field: 'model', message: 'Le modèle ne peut pas être vide.' });
    else updateData.model = trimmed;
  }

  if (year !== undefined) {
    const parsedYear = Number(year);
    if (!Number.isInteger(parsedYear) || parsedYear < 1990 || parsedYear > 2100) {
      details.push({ field: 'year', message: 'L’année doit être un entier valide (1990-2100).' });
    } else {
      updateData.year = parsedYear;
    }
  }

  if (plateNumber !== undefined) {
    const normalizedPlate = typeof plateNumber === 'string' ? plateNumber.trim().toUpperCase() : '';
    if (!normalizedPlate) {
      details.push({ field: 'plateNumber', message: 'L’immatriculation ne peut pas être vide.' });
    } else {
      updateData.plateNumber = normalizedPlate;
    }
  }

  if (category !== undefined) {
    if (!CATEGORIES.includes(category)) {
      details.push({ field: 'category', message: `Catégorie invalide (${CATEGORIES.join(', ')}).` });
    } else {
      updateData.category = category;
    }
  }

  if (fuelType !== undefined) {
    if (!FUEL_TYPES.includes(fuelType)) {
      details.push({ field: 'fuelType', message: `Carburant invalide (${FUEL_TYPES.join(', ')}).` });
    } else {
      updateData.fuelType = fuelType;
    }
  }

  if (transmission !== undefined) {
    if (!TRANSMISSIONS.includes(transmission)) {
      details.push({ field: 'transmission', message: `Transmission invalide (${TRANSMISSIONS.join(', ')}).` });
    } else {
      updateData.transmission = transmission;
    }
  }

  if (seats !== undefined) {
    const parsedSeats = Number(seats);
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      details.push({ field: 'seats', message: 'Le nombre de places doit être un entier positif.' });
    } else {
      updateData.seats = parsedSeats;
    }
  }

  if (dailyPrice !== undefined) {
    const parsedPrice = Number(dailyPrice);
    if (dailyPrice === null || dailyPrice === '' || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      details.push({ field: 'dailyPrice', message: 'Le tarif journalier doit être supérieur à 0.' });
    } else {
      updateData.dailyPrice = parsedPrice;
    }
  }

  if (mileage !== undefined) {
    const parsedMileage = Number(mileage);
    if (!Number.isInteger(parsedMileage) || parsedMileage < 0) {
      details.push({ field: 'mileage', message: 'Le kilométrage doit être un entier >= 0.' });
    } else {
      updateData.mileage = parsedMileage;
    }
  }

  if (imageUrl !== undefined) {
    if (imageUrl !== null && typeof imageUrl !== 'string') {
      details.push({ field: 'imageUrl', message: 'L’URL de l’image est invalide.' });
    } else if (typeof imageUrl === 'string' && imageUrl.trim() && !isValidImageUrl(imageUrl.trim())) {
      details.push({
        field: 'imageUrl',
        message: 'L’URL de l’image doit commencer par http://, https:// ou /images/.',
      });
    } else {
      updateData.imageUrl = typeof imageUrl === 'string' && imageUrl.trim() ? imageUrl.trim() : null;
    }
  }

  if (description !== undefined) {
    if (description !== null && typeof description !== 'string') {
      details.push({ field: 'description', message: 'La description est invalide.' });
    } else {
      updateData.description =
        typeof description === 'string' && description.trim() ? description.trim() : null;
    }
  }

  if (status !== undefined) {
    if (!VEHICLE_STATUSES.includes(status)) {
      details.push({ field: 'status', message: `Statut invalide (${VEHICLE_STATUSES.join(', ')}).` });
    } else {
      updateData.status = status;
    }
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de mise à jour du véhicule sont invalides.',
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

  if (updateData.plateNumber && updateData.plateNumber !== existingVehicle.plateNumber) {
    const duplicate = await prisma.vehicle.findUnique({
      where: { plateNumber: updateData.plateNumber },
    });
    if (duplicate) {
      throw new ApiError(
        409,
        'PLATE_ALREADY_EXISTS',
        'Un autre véhicule possède déjà cette plaque d’immatriculation.'
      );
    }
  }

  let updated;
  try {
    updated = await prisma.vehicle.update({
      where: { id: vehicleId },
      data: updateData,
    });
  } catch (err) {
    if (err && err.code === 'P2002') {
      throw new ApiError(
        409,
        'PLATE_ALREADY_EXISTS',
        'Un autre véhicule possède déjà cette plaque d’immatriculation.'
      );
    }
    throw err;
  }

  return res.status(200).json(serializeVehicle(updated));
}

async function archiveVehicle(req, res) {
  const vehicleId = parseVehicleId(req.params.id);

  const existingVehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
  });

  if (!existingVehicle) {
    throw new ApiError(
      404,
      'VEHICLE_NOT_FOUND',
      'Véhicule introuvable.'
    );
  }

  const activeReservationsCount = await prisma.reservation.count({
    where: {
      vehicleId,
      status: { in: ACTIVE_RESERVATION_STATUSES },
    },
  });

  if (activeReservationsCount > 0) {
    throw new ApiError(
      422,
      'VEHICLE_HAS_ACTIVE_RESERVATIONS',
      'Impossible d’archiver ce véhicule : des réservations actives ou à venir y sont rattachées.'
    );
  }

  const archived = await prisma.vehicle.update({
    where: { id: vehicleId },
    data: { status: 'ARCHIVE' },
  });

  return res.status(200).json(serializeVehicle(archived));
}

module.exports = {
  serializeVehicle,
  listVehicles,
  getVehicleById,
  getVehicleAvailability,
  createVehicle,
  updateVehicle,
  archiveVehicle,
};
