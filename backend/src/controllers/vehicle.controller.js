const prisma = require('../lib/prisma');
const { ApiError } = require('../utils/apiError');
const { parseUtcDate, diffDaysUtc } = require('../utils/dateUtils');

const CATEGORIES = ['CITADINE', 'BERLINE', 'SUV', 'UTILITAIRE', 'LUXE'];
const FUEL_TYPES = ['ESSENCE', 'DIESEL', 'HYBRIDE', 'ELECTRIQUE'];
const TRANSMISSIONS = ['MANUELLE', 'AUTOMATIQUE'];
const VEHICLE_STATUSES = ['DISPONIBLE', 'LOUE', 'MAINTENANCE', 'ARCHIVE'];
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

module.exports = {
  serializeVehicle,
  listVehicles,
};
