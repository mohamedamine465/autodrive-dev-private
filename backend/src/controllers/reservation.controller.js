const prisma = require('../lib/prisma');
const { ApiError } = require('../utils/apiError');
const { parseUtcDate, formatDateOnly, diffDaysUtc } = require('../utils/dateUtils');

function roundAmount(value) {
  return Number(Number(value).toFixed(2));
}

function validateAndParseOptionIds(optionIds, details) {
  if (optionIds === undefined || optionIds === null) {
    return [];
  }
  if (!Array.isArray(optionIds)) {
    details.push({
      field: 'optionIds',
      message: 'Le champ optionIds doit être un tableau d’identifiants.',
    });
    return [];
  }

  const parsed = [];
  for (const rawId of optionIds) {
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      details.push({
        field: 'optionIds',
        message: 'Chaque identifiant d’option doit être un entier positif.',
      });
      return [];
    }
    if (!parsed.includes(id)) {
      parsed.push(id);
    }
  }
  return parsed;
}

function computePricingBreakdown(dailyPriceNumber, daysCount, activeOptions) {
  const baseVehiclePrice = roundAmount(dailyPriceNumber * daysCount);
  const options = activeOptions.map((opt) => {
    const unitPrice = Number(opt.price);
    const subtotal =
      opt.pricingType === 'PER_DAY'
        ? roundAmount(unitPrice * daysCount)
        : roundAmount(unitPrice);

    return {
      optionId: opt.id,
      name: opt.name,
      pricingType: opt.pricingType,
      unitPrice,
      subtotal,
    };
  });

  const optionsTotal = roundAmount(
    options.reduce((acc, item) => acc + item.subtotal, 0)
  );
  const totalPrice = roundAmount(baseVehiclePrice + optionsTotal);

  return {
    baseVehiclePrice,
    options,
    optionsTotal,
    totalPrice,
  };
}

async function calculateQuote(req, res) {
  const { vehicleId, startDate, endDate, optionIds } = req.body || {};
  const details = [];

  const parsedVehicleId = Number(vehicleId);
  if (!Number.isInteger(parsedVehicleId) || parsedVehicleId <= 0) {
    details.push({
      field: 'vehicleId',
      message: 'L’identifiant du véhicule est requis et doit être un entier positif.',
    });
  }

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

  let daysCount = 0;
  if (parsedStart && parsedEnd) {
    daysCount = diffDaysUtc(parsedStart, parsedEnd);
    if (daysCount < 1) {
      details.push({
        field: 'endDate',
        message: 'La date de fin doit être strictement supérieure à la date de début (minimum 1 jour).',
      });
    }
  }

  const uniqueOptionIds = validateAndParseOptionIds(optionIds, details);

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les paramètres de simulation du devis sont invalides.',
      details
    );
  }

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: parsedVehicleId },
  });

  if (!vehicle || vehicle.status === 'ARCHIVE') {
    throw new ApiError(
      404,
      'VEHICLE_NOT_FOUND',
      'Véhicule introuvable ou indisponible à la location.'
    );
  }

  const activeOptions =
    uniqueOptionIds.length > 0
      ? await prisma.option.findMany({
          where: {
            id: { in: uniqueOptionIds },
            isActive: true,
          },
          orderBy: { id: 'asc' },
        })
      : [];

  const dailyPrice = Number(vehicle.dailyPrice);
  const breakdown = computePricingBreakdown(dailyPrice, daysCount, activeOptions);

  return res.status(200).json({
    vehicleId: vehicle.id,
    startDate: formatDateOnly(parsedStart),
    endDate: formatDateOnly(parsedEnd),
    daysCount,
    dailyPrice,
    baseVehiclePrice: breakdown.baseVehiclePrice,
    options: breakdown.options,
    optionsTotal: breakdown.optionsTotal,
    totalPrice: breakdown.totalPrice,
  });
}

module.exports = {
  roundAmount,
  validateAndParseOptionIds,
  computePricingBreakdown,
  calculateQuote,
};
