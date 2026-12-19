const prisma = require('../lib/prisma');
const { ApiError } = require('../utils/apiError');
const { sanitizeUser } = require('../utils/sanitizeUser');
const { serializeVehicle } = require('./vehicle.controller');
const {
  parseUtcDate,
  formatDateOnly,
  diffDaysUtc,
  getTodayUtcString,
} = require('../utils/dateUtils');
const { buildReservationPdfBuffer } = require('../utils/pdfGenerator');

const ACTIVE_RESERVATION_STATUSES = ['EN_ATTENTE', 'CONFIRMEE', 'EN_COURS'];
const ALL_RESERVATION_STATUSES = [
  'EN_ATTENTE',
  'CONFIRMEE',
  'REFUSEE',
  'ANNULEE',
  'EN_COURS',
  'TERMINEE',
];
const ALL_PAYMENT_STATUSES = ['NON_PAYE', 'PARTIELLEMENT_PAYE', 'PAYE'];
const BLOCKING_MAINTENANCE_STATUSES = ['PLANIFIEE', 'EN_COURS'];
const MS_24_HOURS = 24 * 60 * 60 * 1000;

function roundAmount(value) {
  return Number(Number(value).toFixed(2));
}

function parseReservationId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Identifiant de réservation invalide.',
      [{ field: 'id', message: 'L’identifiant doit être un entier positif.' }]
    );
  }
  return id;
}

function serializeReservation(reservation) {
  if (!reservation) return null;

  const serialized = {
    ...reservation,
    startDate: formatDateOnly(reservation.startDate),
    endDate: formatDateOnly(reservation.endDate),
    actualReturnDate: formatDateOnly(reservation.actualReturnDate),
    dailyPriceSnapshot: Number(reservation.dailyPriceSnapshot),
    optionsTotal: Number(reservation.optionsTotal),
    basePrice: Number(reservation.basePrice),
    penaltyAmount: Number(reservation.penaltyAmount),
    totalPrice: Number(reservation.totalPrice),
    amountPaid: Number(reservation.amountPaid),
  };

  if (reservation.vehicle) {
    serialized.vehicle = serializeVehicle(reservation.vehicle);
  }

  if (reservation.user) {
    serialized.user = sanitizeUser(reservation.user);
  }

  if (reservation.validatedBy) {
    serialized.validatedBy = sanitizeUser(reservation.validatedBy);
  }

  if (reservation.checkedOutBy) {
    serialized.checkedOutBy = sanitizeUser(reservation.checkedOutBy);
  }

  if (reservation.checkedInBy) {
    serialized.checkedInBy = sanitizeUser(reservation.checkedInBy);
  }

  if (Array.isArray(reservation.options)) {
    serialized.options = reservation.options.map((ro) => ({
      id: ro.id,
      optionId: ro.optionId,
      name: ro.option?.name || undefined,
      unitPriceSnapshot: Number(ro.unitPriceSnapshot),
      pricingTypeSnapshot: ro.pricingTypeSnapshot,
      subtotal: Number(ro.subtotal),
    }));
  }

  return serialized;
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

async function generateNextReference(tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(20260419)`;
  const year = new Date().getUTCFullYear();
  const prefix = `RES-${year}-`;

  const latest = await tx.reservation.findFirst({
    where: {
      reference: { startsWith: prefix },
    },
    orderBy: { reference: 'desc' },
    select: { reference: true },
  });

  let nextNumber = 1;
  if (latest?.reference) {
    const suffix = Number(latest.reference.slice(prefix.length));
    if (Number.isInteger(suffix) && suffix >= 1) {
      nextNumber = suffix + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(4, '0')}`;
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

async function createReservation(req, res) {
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
  const todayStr = getTodayUtcString();

  if (!parsedStart) {
    details.push({
      field: 'startDate',
      message: 'La date de début doit être au format YYYY-MM-DD valide.',
    });
  } else if (formatDateOnly(parsedStart) < todayStr) {
    details.push({
      field: 'startDate',
      message: 'La date de début ne peut pas être antérieure à la date d’aujourd’hui (RG-02).',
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
        message: 'La date de fin doit être strictement supérieure à la date de début (RG-02).',
      });
    }
  }

  const uniqueOptionIds = validateAndParseOptionIds(optionIds, details);

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de la réservation sont invalides.',
      details
    );
  }

  const createdReservation = await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw`SELECT id FROM vehicles WHERE id = ${parsedVehicleId} FOR UPDATE`;
    if (!Array.isArray(lockedRows) || lockedRows.length === 0) {
      throw new ApiError(
        404,
        'VEHICLE_NOT_FOUND',
        'Véhicule introuvable.'
      );
    }

    const vehicle = await tx.vehicle.findUnique({
      where: { id: parsedVehicleId },
    });

    if (!vehicle || vehicle.status === 'ARCHIVE') {
      throw new ApiError(
        404,
        'VEHICLE_NOT_FOUND',
        'Véhicule introuvable ou archivé.'
      );
    }

    const conflictingReservation = await tx.reservation.findFirst({
      where: {
        vehicleId: parsedVehicleId,
        status: { in: ACTIVE_RESERVATION_STATUSES },
        startDate: { lte: parsedEnd },
        endDate: { gte: parsedStart },
      },
      select: { id: true, reference: true },
    });

    if (conflictingReservation) {
      throw new ApiError(
        409,
        'OVERBOOKING_CONFLICT',
        'Ce véhicule est déjà réservé sur les dates choisies.'
      );
    }

    const conflictingMaintenance = await tx.maintenance.findFirst({
      where: {
        vehicleId: parsedVehicleId,
        status: { in: BLOCKING_MAINTENANCE_STATUSES },
        startDate: { not: null, lte: parsedEnd },
        endDate: { not: null, gte: parsedStart },
      },
      select: { id: true },
    });

    if (conflictingMaintenance) {
      throw new ApiError(
        409,
        'OVERBOOKING_CONFLICT',
        'Ce véhicule est planifié en maintenance sur les dates choisies.'
      );
    }

    let activeOptions = [];
    if (uniqueOptionIds.length > 0) {
      activeOptions = await tx.option.findMany({
        where: {
          id: { in: uniqueOptionIds },
          isActive: true,
        },
        orderBy: { id: 'asc' },
      });

      if (activeOptions.length !== uniqueOptionIds.length) {
        throw new ApiError(
          400,
          'VALIDATION_ERROR',
          'Une ou plusieurs options sélectionnées sont introuvables ou inactives.',
          [{ field: 'optionIds', message: 'Option invalide ou inactive.' }]
        );
      }
    }

    const dailyPriceSnapshot = Number(vehicle.dailyPrice);
    const breakdown = computePricingBreakdown(dailyPriceSnapshot, daysCount, activeOptions);
    const reference = await generateNextReference(tx);

    return tx.reservation.create({
      data: {
        reference,
        userId: req.user.id,
        vehicleId: vehicle.id,
        startDate: parsedStart,
        endDate: parsedEnd,
        status: 'EN_ATTENTE',
        dailyPriceSnapshot,
        daysCount,
        optionsTotal: breakdown.optionsTotal,
        basePrice: breakdown.totalPrice,
        lateDays: 0,
        penaltyAmount: 0,
        totalPrice: breakdown.totalPrice,
        paymentStatus: 'NON_PAYE',
        amountPaid: 0,
        options:
          breakdown.options.length > 0
            ? {
                create: breakdown.options.map((opt) => ({
                  optionId: opt.optionId,
                  unitPriceSnapshot: opt.unitPrice,
                  pricingTypeSnapshot: opt.pricingType,
                  subtotal: opt.subtotal,
                })),
              }
            : undefined,
      },
      include: {
        vehicle: true,
        options: {
          include: { option: true },
        },
      },
    });
  });

  return res.status(201).json(serializeReservation(createdReservation));
}

async function listReservations(req, res) {
  const { status, paymentStatus, vehicleId, search, overdueOnly } = req.query;
  const details = [];
  const andConditions = [];

  if (req.user.role === 'CLIENT') {
    andConditions.push({ userId: req.user.id });
  }

  if (status !== undefined && status !== '') {
    if (!ALL_RESERVATION_STATUSES.includes(status)) {
      details.push({
        field: 'status',
        message: `Statut invalide. Valeurs acceptées : ${ALL_RESERVATION_STATUSES.join(', ')}.`,
      });
    } else {
      andConditions.push({ status });
    }
  }

  if (paymentStatus !== undefined && paymentStatus !== '') {
    if (!ALL_PAYMENT_STATUSES.includes(paymentStatus)) {
      details.push({
        field: 'paymentStatus',
        message: `Statut de paiement invalide. Valeurs acceptées : ${ALL_PAYMENT_STATUSES.join(', ')}.`,
      });
    } else {
      andConditions.push({ paymentStatus });
    }
  }

  if (vehicleId !== undefined && vehicleId !== '') {
    const parsedVehicleId = Number(vehicleId);
    if (!Number.isInteger(parsedVehicleId) || parsedVehicleId <= 0) {
      details.push({
        field: 'vehicleId',
        message: 'Le filtre vehicleId doit être un entier positif.',
      });
    } else {
      andConditions.push({ vehicleId: parsedVehicleId });
    }
  }

  if (overdueOnly === 'true') {
    const todayUtc = parseUtcDate(getTodayUtcString());
    andConditions.push({
      status: 'EN_COURS',
      endDate: { lt: todayUtc },
    });
  }

  if (typeof search === 'string' && search.trim()) {
    const q = search.trim();
    const orSearch = [
      { reference: { contains: q, mode: 'insensitive' } },
      { vehicle: { brand: { contains: q, mode: 'insensitive' } } },
      { vehicle: { model: { contains: q, mode: 'insensitive' } } },
      { vehicle: { plateNumber: { contains: q, mode: 'insensitive' } } },
    ];

    if (req.user.role !== 'CLIENT') {
      orSearch.push(
        { user: { firstName: { contains: q, mode: 'insensitive' } } },
        { user: { lastName: { contains: q, mode: 'insensitive' } } },
        { user: { email: { contains: q, mode: 'insensitive' } } }
      );
    }

    andConditions.push({ OR: orSearch });
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les filtres de réservation sont invalides.',
      details
    );
  }

  const where = andConditions.length > 0 ? { AND: andConditions } : {};

  const reservations = await prisma.reservation.findMany({
    where,
    include: {
      vehicle: true,
      user: req.user.role !== 'CLIENT',
      options: {
        include: { option: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.status(200).json({
    data: reservations.map(serializeReservation),
  });
}

async function getReservationById(req, res) {
  const reservationId = parseReservationId(req.params.id);

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: {
      vehicle: true,
      user: true,
      validatedBy: true,
      checkedOutBy: true,
      checkedInBy: true,
      options: {
        include: { option: true },
      },
    },
  });

  if (!reservation) {
    throw new ApiError(
      404,
      'RESERVATION_NOT_FOUND',
      'Réservation introuvable.'
    );
  }

  if (req.user.role === 'CLIENT' && reservation.userId !== req.user.id) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Accès interdit : cette réservation appartient à un autre client.'
    );
  }

  return res.status(200).json(serializeReservation(reservation));
}

async function cancelReservation(req, res) {
  const reservationId = parseReservationId(req.params.id);
  const { cancellationReason } = req.body || {};

  if (
    cancellationReason !== undefined &&
    cancellationReason !== null &&
    typeof cancellationReason !== 'string'
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Le motif d’annulation doit être une chaîne de caractères.',
      [{ field: 'cancellationReason', message: 'Motif d’annulation invalide.' }]
    );
  }

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
  });

  if (!reservation) {
    throw new ApiError(
      404,
      'RESERVATION_NOT_FOUND',
      'Réservation introuvable.'
    );
  }

  if (req.user.role === 'CLIENT' && reservation.userId !== req.user.id) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Accès interdit : vous ne pouvez pas annuler la réservation d’un autre client.'
    );
  }

  if (reservation.status !== 'EN_ATTENTE' && reservation.status !== 'CONFIRMEE') {
    throw new ApiError(
      422,
      'INVALID_TRANSITION',
      `Impossible d’annuler une réservation ayant le statut ${reservation.status} (RG-06).`
    );
  }

  if (reservation.status === 'CONFIRMEE' && req.user.role === 'CLIENT') {
    const msUntilStart = reservation.startDate.getTime() - Date.now();
    if (msUntilStart < MS_24_HOURS) {
      throw new ApiError(
        422,
        'CANCELLATION_WINDOW_EXPIRED',
        'Une réservation confirmée ne peut plus être annulée à moins de 24 heures du départ (RG-04). Veuillez contacter l’agence.'
      );
    }
  }

  const updated = await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      status: 'ANNULEE',
      cancelledAt: new Date(),
      cancellationReason:
        typeof cancellationReason === 'string' && cancellationReason.trim()
          ? cancellationReason.trim()
          : null,
    },
    include: {
      vehicle: true,
      user: true,
      options: {
        include: { option: true },
      },
    },
  });

  return res.status(200).json(serializeReservation(updated));
}

async function validateReservation(req, res) {
  const reservationId = parseReservationId(req.params.id);
  const { decision, refusalReason } = req.body || {};

  const details = [];
  if (decision !== 'CONFIRMEE' && decision !== 'REFUSEE') {
    details.push({
      field: 'decision',
      message: 'La décision doit être CONFIRMEE ou REFUSEE.',
    });
  }

  const trimmedReason = typeof refusalReason === 'string' ? refusalReason.trim() : '';
  if (decision === 'REFUSEE' && !trimmedReason) {
    details.push({
      field: 'refusalReason',
      message: 'Un motif de refus est obligatoire pour refuser une demande.',
    });
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de validation sont invalides.',
      details
    );
  }

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
  });

  if (!reservation) {
    throw new ApiError(
      404,
      'RESERVATION_NOT_FOUND',
      'Réservation introuvable.'
    );
  }

  if (reservation.status !== 'EN_ATTENTE') {
    throw new ApiError(
      422,
      'INVALID_TRANSITION',
      `Seule une réservation EN_ATTENTE peut être validée ou refusée (statut actuel : ${reservation.status}).`
    );
  }

  const updated = await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      status: decision,
      refusalReason: decision === 'REFUSEE' ? trimmedReason : null,
      validatedById: req.user.id,
      validatedAt: new Date(),
    },
    include: {
      vehicle: true,
      user: true,
      validatedBy: true,
      options: {
        include: { option: true },
      },
    },
  });

  return res.status(200).json(serializeReservation(updated));
}

async function checkOutReservation(req, res) {
  const reservationId = parseReservationId(req.params.id);
  const { startMileage, checkOutNotes } = req.body || {};

  const details = [];
  if (
    startMileage === undefined ||
    startMileage === null ||
    startMileage === '' ||
    !Number.isInteger(Number(startMileage))
  ) {
    details.push({
      field: 'startMileage',
      message: 'Le kilométrage de départ est requis et doit être un nombre entier.',
    });
  }

  if (
    checkOutNotes !== undefined &&
    checkOutNotes !== null &&
    typeof checkOutNotes !== 'string'
  ) {
    details.push({
      field: 'checkOutNotes',
      message: 'Les observations de départ doivent être une chaîne de caractères.',
    });
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de départ (check-out) sont invalides.',
      details
    );
  }

  const parsedStartMileage = Number(startMileage);
  if (parsedStartMileage < 0) {
    throw new ApiError(
      422,
      'INVALID_MILEAGE',
      'Le kilométrage de départ ne peut pas être négatif (RG-07).'
    );
  }

  const updatedReservation = await prisma.$transaction(async (tx) => {
    const reservation = await tx.reservation.findUnique({
      where: { id: reservationId },
      include: { vehicle: true },
    });

    if (!reservation) {
      throw new ApiError(
        404,
        'RESERVATION_NOT_FOUND',
        'Réservation introuvable.'
      );
    }

    if (reservation.status !== 'CONFIRMEE') {
      throw new ApiError(
        422,
        'INVALID_TRANSITION',
        `Le départ (check-out) n’est autorisé que pour une réservation CONFIRMEE (statut actuel : ${reservation.status}).`
      );
    }

    if (parsedStartMileage < reservation.vehicle.mileage) {
      throw new ApiError(
        422,
        'INVALID_MILEAGE',
        `Le kilométrage de départ (${parsedStartMileage} km) doit être supérieur ou égal au kilométrage actuel du véhicule (${reservation.vehicle.mileage} km) (RG-07).`
      );
    }

    await tx.vehicle.update({
      where: { id: reservation.vehicleId },
      data: { status: 'LOUE' },
    });

    return tx.reservation.update({
      where: { id: reservationId },
      data: {
        status: 'EN_COURS',
        checkedOutAt: new Date(),
        checkedOutById: req.user.id,
        startMileage: parsedStartMileage,
        checkOutNotes:
          typeof checkOutNotes === 'string' && checkOutNotes.trim()
            ? checkOutNotes.trim()
            : null,
      },
      include: {
        vehicle: true,
        user: true,
        validatedBy: true,
        checkedOutBy: true,
        options: {
          include: { option: true },
        },
      },
    });
  });

  return res.status(200).json(serializeReservation(updatedReservation));
}

async function checkInReservation(req, res) {
  const reservationId = parseReservationId(req.params.id);
  const { actualReturnDate, endMileage, checkInNotes } = req.body || {};

  const details = [];
  const parsedActualReturn = parseUtcDate(actualReturnDate);
  if (!parsedActualReturn) {
    details.push({
      field: 'actualReturnDate',
      message: 'La date réelle de retour est requise au format strict YYYY-MM-DD.',
    });
  }

  if (
    endMileage === undefined ||
    endMileage === null ||
    endMileage === '' ||
    !Number.isInteger(Number(endMileage))
  ) {
    details.push({
      field: 'endMileage',
      message: 'Le kilométrage de retour est requis et doit être un nombre entier.',
    });
  }

  if (
    checkInNotes !== undefined &&
    checkInNotes !== null &&
    typeof checkInNotes !== 'string'
  ) {
    details.push({
      field: 'checkInNotes',
      message: 'Les observations de retour doivent être une chaîne de caractères.',
    });
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de retour (check-in) sont invalides.',
      details
    );
  }

  const parsedEndMileage = Number(endMileage);

  const updatedReservation = await prisma.$transaction(async (tx) => {
    const reservation = await tx.reservation.findUnique({
      where: { id: reservationId },
      include: { vehicle: true },
    });

    if (!reservation) {
      throw new ApiError(
        404,
        'RESERVATION_NOT_FOUND',
        'Réservation introuvable.'
      );
    }

    if (reservation.status !== 'EN_COURS') {
      throw new ApiError(
        422,
        'INVALID_TRANSITION',
        `Le retour (check-in) n’est autorisé que pour une réservation EN_COURS (statut actuel : ${reservation.status}).`
      );
    }

    if (diffDaysUtc(reservation.startDate, parsedActualReturn) < 0) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'La date réelle de retour ne peut pas être antérieure à la date de début de la location.',
        [
          {
            field: 'actualReturnDate',
            message: 'Date de retour antérieure à la date de début.',
          },
        ]
      );
    }

    const minRequiredMileage =
      reservation.startMileage !== null && reservation.startMileage !== undefined
        ? reservation.startMileage
        : reservation.vehicle.mileage;

    if (parsedEndMileage < minRequiredMileage) {
      throw new ApiError(
        422,
        'INVALID_MILEAGE',
        `Le kilométrage de retour (${parsedEndMileage} km) doit être supérieur ou égal au kilométrage de départ (${minRequiredMileage} km) (RG-07).`
      );
    }

    // RG-05 : calcul des pénalités de retard (+20 % par jour de retard)
    const diffFromEnd = diffDaysUtc(reservation.endDate, parsedActualReturn);
    const lateDays = diffFromEnd > 0 ? diffFromEnd : 0;
    const dailySnapshot = Number(reservation.dailyPriceSnapshot);
    const penaltyAmount =
      lateDays > 0 ? Number((lateDays * dailySnapshot * 1.2).toFixed(2)) : 0;
    const basePriceNumber = Number(reservation.basePrice);
    const totalPrice = Number((basePriceNumber + penaltyAmount).toFixed(2));

    const amountPaidNumber = Number(reservation.amountPaid);
    let nextPaymentStatus = reservation.paymentStatus;
    if (nextPaymentStatus === 'PAYE' && amountPaidNumber < totalPrice) {
      nextPaymentStatus = amountPaidNumber > 0 ? 'PARTIELLEMENT_PAYE' : 'NON_PAYE';
    }

    await tx.vehicle.update({
      where: { id: reservation.vehicleId },
      data: {
        mileage: parsedEndMileage,
        status: 'DISPONIBLE',
      },
    });

    return tx.reservation.update({
      where: { id: reservationId },
      data: {
        status: 'TERMINEE',
        actualReturnDate: parsedActualReturn,
        checkedInAt: new Date(),
        checkedInById: req.user.id,
        endMileage: parsedEndMileage,
        checkInNotes:
          typeof checkInNotes === 'string' && checkInNotes.trim()
            ? checkInNotes.trim()
            : null,
        lateDays,
        penaltyAmount,
        totalPrice,
        paymentStatus: nextPaymentStatus,
      },
      include: {
        vehicle: true,
        user: true,
        validatedBy: true,
        checkedOutBy: true,
        checkedInBy: true,
        options: {
          include: { option: true },
        },
      },
    });
  });

  return res.status(200).json(serializeReservation(updatedReservation));
}

async function updateReservationPayment(req, res) {
  const reservationId = parseReservationId(req.params.id);
  const { paymentStatus, amountPaid } = req.body || {};

  if (!ALL_PAYMENT_STATUSES.includes(paymentStatus)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `Le statut de paiement doit être l’une des valeurs : ${ALL_PAYMENT_STATUSES.join(', ')}.`,
      [{ field: 'paymentStatus', message: 'Statut de paiement invalide.' }]
    );
  }

  const parsedAmount = Number(amountPaid);
  if (
    amountPaid === undefined ||
    amountPaid === null ||
    amountPaid === '' ||
    Number.isNaN(parsedAmount)
  ) {
    throw new ApiError(
      400,
      'INVALID_PAYMENT_AMOUNT',
      'Le montant encaissé est requis et doit être un nombre valide.'
    );
  }

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
  });

  if (!reservation) {
    throw new ApiError(
      404,
      'RESERVATION_NOT_FOUND',
      'Réservation introuvable.'
    );
  }

  if (reservation.status === 'REFUSEE' || reservation.status === 'ANNULEE') {
    throw new ApiError(
      422,
      'INVALID_TRANSITION',
      `Impossible d’enregistrer un paiement sur une réservation ${reservation.status}.`
    );
  }

  const totalPrice = roundAmount(reservation.totalPrice);
  const roundedAmount = roundAmount(parsedAmount);

  if (roundedAmount < 0 || roundedAmount > totalPrice) {
    throw new ApiError(
      400,
      'INVALID_PAYMENT_AMOUNT',
      `Le montant encaissé doit être compris entre 0 et ${totalPrice} MAD.`
    );
  }

  if (paymentStatus === 'NON_PAYE' && roundedAmount !== 0) {
    throw new ApiError(
      400,
      'INVALID_PAYMENT_AMOUNT',
      'Pour le statut NON_PAYE, le montant encaissé doit être égal à 0 MAD.'
    );
  }

  if (paymentStatus === 'PAYE' && roundedAmount !== totalPrice) {
    throw new ApiError(
      400,
      'INVALID_PAYMENT_AMOUNT',
      `Pour le statut PAYE, le montant encaissé doit être égal au total (${totalPrice} MAD).`
    );
  }

  if (
    paymentStatus === 'PARTIELLEMENT_PAYE' &&
    (roundedAmount <= 0 || roundedAmount >= totalPrice)
  ) {
    throw new ApiError(
      400,
      'INVALID_PAYMENT_AMOUNT',
      'Un paiement partiel doit être strictement supérieur à 0 MAD et inférieur au total.'
    );
  }

  const updated = await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      paymentStatus,
      amountPaid: roundedAmount,
    },
    include: {
      vehicle: true,
      user: true,
      validatedBy: true,
      checkedOutBy: true,
      checkedInBy: true,
      options: {
        include: { option: true },
      },
    },
  });

  return res.status(200).json(serializeReservation(updated));
}

async function downloadReservationPdf(req, res) {
  const reservationId = parseReservationId(req.params.id);

  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: {
      vehicle: true,
      user: true,
      options: {
        include: { option: true },
      },
    },
  });

  if (!reservation) {
    throw new ApiError(
      404,
      'RESERVATION_NOT_FOUND',
      'Réservation introuvable.'
    );
  }

  if (req.user.role === 'CLIENT' && reservation.userId !== req.user.id) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Accès interdit : vous ne pouvez pas télécharger le contrat d’un autre client.'
    );
  }

  const pdfBuffer = await buildReservationPdfBuffer(reservation);
  const filename = `contrat-${reservation.reference}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Length', pdfBuffer.length);

  return res.status(200).send(pdfBuffer);
}

module.exports = {
  roundAmount,
  serializeReservation,
  validateAndParseOptionIds,
  computePricingBreakdown,
  calculateQuote,
  createReservation,
  listReservations,
  getReservationById,
  cancelReservation,
  validateReservation,
  checkOutReservation,
  checkInReservation,
  updateReservationPayment,
  downloadReservationPdf,
};
