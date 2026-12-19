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

const MAINTENANCE_TYPES = [
  'VIDANGE',
  'REVISION',
  'REPARATION',
  'CONTROLE_TECHNIQUE',
  'PNEUS',
  'CARROSSERIE',
  'AUTRE',
];

const MAINTENANCE_STATUSES = [
  'SIGNALEE',
  'PLANIFIEE',
  'EN_COURS',
  'TERMINEE',
  'ANNULEE',
];

const ADMIN_CREATABLE_STATUSES = ['SIGNALEE', 'PLANIFIEE', 'EN_COURS'];

function parseMaintenanceId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Identifiant de maintenance invalide.',
      [{ field: 'id', message: 'L’identifiant doit être un entier positif.' }]
    );
  }
  return id;
}

function serializeMaintenance(maintenance) {
  if (!maintenance) return null;

  const serialized = {
    ...maintenance,
    startDate: formatDateOnly(maintenance.startDate),
    endDate: formatDateOnly(maintenance.endDate),
    cost:
      maintenance.cost !== null && maintenance.cost !== undefined
        ? Number(maintenance.cost)
        : null,
  };

  if (maintenance.vehicle) {
    serialized.vehicle = serializeVehicle(maintenance.vehicle);
  }

  if (maintenance.reportedBy) {
    serialized.reportedBy = sanitizeUser(maintenance.reportedBy);
  }

  return serialized;
}

async function listMaintenances(req, res) {
  const { vehicleId, status, upcomingOnly } = req.query;
  const details = [];
  const andConditions = [];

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

  if (status !== undefined && status !== '') {
    if (!MAINTENANCE_STATUSES.includes(status)) {
      details.push({
        field: 'status',
        message: `Statut invalide. Valeurs acceptées : ${MAINTENANCE_STATUSES.join(', ')}.`,
      });
    } else {
      andConditions.push({ status });
    }
  }

  if (upcomingOnly === 'true') {
    const todayUtc = parseUtcDate(getTodayUtcString());
    andConditions.push({
      OR: [
        { status: 'EN_COURS' },
        {
          status: 'PLANIFIEE',
          endDate: { gte: todayUtc },
        },
      ],
    });
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les filtres de maintenance sont invalides.',
      details
    );
  }

  const where = andConditions.length > 0 ? { AND: andConditions } : {};

  const maintenances = await prisma.maintenance.findMany({
    where,
    include: {
      vehicle: true,
      reportedBy: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.status(200).json({
    data: maintenances.map(serializeMaintenance),
  });
}

async function createMaintenance(req, res) {
  const { vehicleId, type, description, startDate, endDate, cost, status } = req.body || {};
  const details = [];

  const parsedVehicleId = Number(vehicleId);
  if (!Number.isInteger(parsedVehicleId) || parsedVehicleId <= 0) {
    details.push({
      field: 'vehicleId',
      message: 'L’identifiant du véhicule est requis et doit être un entier positif.',
    });
  }

  if (!MAINTENANCE_TYPES.includes(type)) {
    details.push({
      field: 'type',
      message: `Le type d’intervention doit être l’une des valeurs : ${MAINTENANCE_TYPES.join(', ')}.`,
    });
  }

  const trimmedDescription = typeof description === 'string' ? description.trim() : '';
  if (!trimmedDescription) {
    details.push({
      field: 'description',
      message: 'La description de l’intervention est obligatoire.',
    });
  }

  let resolvedStatus = 'SIGNALEE';
  if (req.user.role === 'AGENT') {
    resolvedStatus = 'SIGNALEE';
  } else {
    if (status !== undefined && status !== null && status !== '') {
      if (!ADMIN_CREATABLE_STATUSES.includes(status)) {
        details.push({
          field: 'status',
          message: `Statut initial invalide (${ADMIN_CREATABLE_STATUSES.join(', ')}).`,
        });
      } else {
        resolvedStatus = status;
      }
    } else if (startDate && endDate) {
      resolvedStatus = 'PLANIFIEE';
    }
  }

  let parsedStart = null;
  let parsedEnd = null;
  const hasStart = startDate !== undefined && startDate !== null && startDate !== '';
  const hasEnd = endDate !== undefined && endDate !== null && endDate !== '';

  if (hasStart) {
    parsedStart = parseUtcDate(startDate);
    if (!parsedStart) {
      details.push({
        field: 'startDate',
        message: 'La date de début doit être au format strict YYYY-MM-DD.',
      });
    }
  }

  if (hasEnd) {
    parsedEnd = parseUtcDate(endDate);
    if (!parsedEnd) {
      details.push({
        field: 'endDate',
        message: 'La date de fin doit être au format strict YYYY-MM-DD.',
      });
    }
  }

  if (resolvedStatus === 'PLANIFIEE' || resolvedStatus === 'EN_COURS') {
    if (!hasStart) {
      details.push({
        field: 'startDate',
        message: 'La date de début est obligatoire pour une maintenance planifiée ou en cours.',
      });
    }
    if (!hasEnd) {
      details.push({
        field: 'endDate',
        message: 'La date de fin est obligatoire pour une maintenance planifiée ou en cours.',
      });
    }
  }

  if (parsedStart && parsedEnd && diffDaysUtc(parsedStart, parsedEnd) < 0) {
    details.push({
      field: 'endDate',
      message: 'La date de fin doit être supérieure ou égale à la date de début.',
    });
  }

  let parsedCost = null;
  if (cost !== undefined && cost !== null && cost !== '') {
    parsedCost = Number(cost);
    if (Number.isNaN(parsedCost) || parsedCost < 0) {
      details.push({
        field: 'cost',
        message: 'Le coût estimé doit être un nombre supérieur ou égal à 0.',
      });
    } else {
      parsedCost = Number(parsedCost.toFixed(2));
    }
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de maintenance sont invalides.',
      details
    );
  }

  const created = await prisma.$transaction(async (tx) => {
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

    if (
      (resolvedStatus === 'PLANIFIEE' || resolvedStatus === 'EN_COURS') &&
      parsedStart &&
      parsedEnd
    ) {
      const conflictingReservation = await tx.reservation.findFirst({
        where: {
          vehicleId: parsedVehicleId,
          status: { in: ['CONFIRMEE', 'EN_COURS'] },
          startDate: { lte: parsedEnd },
          endDate: { gte: parsedStart },
        },
        select: { id: true, reference: true },
      });

      if (conflictingReservation) {
        throw new ApiError(
          409,
          'OVERBOOKING_CONFLICT',
          `Conflit avec la réservation ${conflictingReservation.reference} confirmée ou en cours sur cette période.`
        );
      }
    }

    if (resolvedStatus === 'EN_COURS') {
      await tx.vehicle.update({
        where: { id: parsedVehicleId },
        data: { status: 'MAINTENANCE' },
      });
    }

    return tx.maintenance.create({
      data: {
        vehicleId: parsedVehicleId,
        reportedById: req.user.id,
        type,
        description: trimmedDescription,
        startDate: parsedStart,
        endDate: parsedEnd,
        cost: parsedCost,
        status: resolvedStatus,
      },
      include: {
        vehicle: true,
        reportedBy: true,
      },
    });
  });

  return res.status(201).json(serializeMaintenance(created));
}

async function updateMaintenance(req, res) {
  const maintenanceId = parseMaintenanceId(req.params.id);
  const { type, description, startDate, endDate, cost, status } = req.body || {};

  const details = [];

  if (
    type === undefined &&
    description === undefined &&
    startDate === undefined &&
    endDate === undefined &&
    cost === undefined &&
    status === undefined
  ) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Aucun champ à modifier n’a été fourni.'
    );
  }

  if (type !== undefined && !MAINTENANCE_TYPES.includes(type)) {
    details.push({
      field: 'type',
      message: `Type d’intervention invalide (${MAINTENANCE_TYPES.join(', ')}).`,
    });
  }

  if (description !== undefined) {
    const trimmed = typeof description === 'string' ? description.trim() : '';
    if (!trimmed) {
      details.push({
        field: 'description',
        message: 'La description ne peut pas être vide.',
      });
    }
  }

  if (status !== undefined && !MAINTENANCE_STATUSES.includes(status)) {
    details.push({
      field: 'status',
      message: `Statut invalide (${MAINTENANCE_STATUSES.join(', ')}).`,
    });
  }

  let parsedStartInput = undefined;
  if (startDate !== undefined) {
    if (startDate === null || startDate === '') {
      parsedStartInput = null;
    } else {
      parsedStartInput = parseUtcDate(startDate);
      if (!parsedStartInput) {
        details.push({
          field: 'startDate',
          message: 'La date de début doit être au format YYYY-MM-DD.',
        });
      }
    }
  }

  let parsedEndInput = undefined;
  if (endDate !== undefined) {
    if (endDate === null || endDate === '') {
      parsedEndInput = null;
    } else {
      parsedEndInput = parseUtcDate(endDate);
      if (!parsedEndInput) {
        details.push({
          field: 'endDate',
          message: 'La date de fin doit être au format YYYY-MM-DD.',
        });
      }
    }
  }

  let parsedCostInput = undefined;
  if (cost !== undefined) {
    if (cost === null || cost === '') {
      parsedCostInput = null;
    } else {
      const num = Number(cost);
      if (Number.isNaN(num) || num < 0) {
        details.push({
          field: 'cost',
          message: 'Le coût doit être un nombre supérieur ou égal à 0.',
        });
      } else {
        parsedCostInput = Number(num.toFixed(2));
      }
    }
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Les données de mise à jour de la maintenance sont invalides.',
      details
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.maintenance.findUnique({
      where: { id: maintenanceId },
    });

    if (!existing) {
      throw new ApiError(
        404,
        'MAINTENANCE_NOT_FOUND',
        'Intervention de maintenance introuvable.'
      );
    }

    await tx.$queryRaw`SELECT id FROM vehicles WHERE id = ${existing.vehicleId} FOR UPDATE`;
    const vehicle = await tx.vehicle.findUnique({
      where: { id: existing.vehicleId },
    });

    const nextStatus = status !== undefined ? status : existing.status;
    const nextStart = parsedStartInput !== undefined ? parsedStartInput : existing.startDate;
    const nextEnd = parsedEndInput !== undefined ? parsedEndInput : existing.endDate;

    if (nextStart && nextEnd && diffDaysUtc(nextStart, nextEnd) < 0) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'La date de fin doit être supérieure ou égale à la date de début.',
        [{ field: 'endDate', message: 'Incohérence entre startDate et endDate.' }]
      );
    }

    if (nextStatus === 'PLANIFIEE' || nextStatus === 'EN_COURS') {
      if (!nextStart || !nextEnd) {
        throw new ApiError(
          400,
          'VALIDATION_ERROR',
          'Les dates de début et de fin sont obligatoires pour planifier ou démarrer une maintenance.',
          [{ field: 'startDate', message: 'Dates de début et de fin requises.' }]
        );
      }

      const conflictingReservation = await tx.reservation.findFirst({
        where: {
          vehicleId: existing.vehicleId,
          status: { in: ['CONFIRMEE', 'EN_COURS'] },
          startDate: { lte: nextEnd },
          endDate: { gte: nextStart },
        },
        select: { id: true, reference: true },
      });

      if (conflictingReservation) {
        throw new ApiError(
          409,
          'OVERBOOKING_CONFLICT',
          `Conflit avec la réservation ${conflictingReservation.reference} confirmée ou en cours sur ces dates.`
        );
      }
    }

    const updateData = {
      status: nextStatus,
      startDate: nextStart,
      endDate: nextEnd,
    };
    if (type !== undefined) updateData.type = type;
    if (description !== undefined) updateData.description = description.trim();
    if (parsedCostInput !== undefined) updateData.cost = parsedCostInput;

    const savedMaintenance = await tx.maintenance.update({
      where: { id: maintenanceId },
      data: updateData,
    });

    if (vehicle) {
      if (nextStatus === 'EN_COURS') {
        if (vehicle.status !== 'ARCHIVE') {
          await tx.vehicle.update({
            where: { id: vehicle.id },
            data: { status: 'MAINTENANCE' },
          });
        }
      } else if (nextStatus === 'TERMINEE' || nextStatus === 'ANNULEE') {
        if (vehicle.status !== 'ARCHIVE' && vehicle.status !== 'LOUE') {
          const otherInProgress = await tx.maintenance.count({
            where: {
              vehicleId: vehicle.id,
              id: { not: maintenanceId },
              status: 'EN_COURS',
            },
          });
          if (otherInProgress === 0) {
            await tx.vehicle.update({
              where: { id: vehicle.id },
              data: { status: 'DISPONIBLE' },
            });
          }
        }
      }
    }

    return tx.maintenance.findUnique({
      where: { id: savedMaintenance.id },
      include: {
        vehicle: true,
        reportedBy: true,
      },
    });
  });

  return res.status(200).json(serializeMaintenance(updated));
}

module.exports = {
  serializeMaintenance,
  listMaintenances,
  createMaintenance,
  updateMaintenance,
};
