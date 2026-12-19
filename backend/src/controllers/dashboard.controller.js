const prisma = require('../lib/prisma');
const { ApiError } = require('../utils/apiError');
const {
  parseUtcDate,
  formatDateOnly,
  diffDaysUtc,
  getTodayUtcString,
} = require('../utils/dateUtils');

function roundAmount(value) {
  return Number(Number(value || 0).toFixed(2));
}

function getCurrentMonthUtcBounds() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const firstDay = new Date(Date.UTC(year, month, 1));
  const lastDay = new Date(Date.UTC(year, month + 1, 0));
  return { firstDay, lastDay };
}

async function getDashboardStats(req, res) {
  const { from, to } = req.query;
  const { firstDay, lastDay } = getCurrentMonthUtcBounds();
  const details = [];

  let parsedFrom = firstDay;
  let parsedTo = lastDay;

  if (from !== undefined && from !== '') {
    parsedFrom = parseUtcDate(from);
    if (!parsedFrom) {
      details.push({
        field: 'from',
        message: 'La date de début (from) doit être au format strict YYYY-MM-DD.',
      });
    }
  }

  if (to !== undefined && to !== '') {
    parsedTo = parseUtcDate(to);
    if (!parsedTo) {
      details.push({
        field: 'to',
        message: 'La date de fin (to) doit être au format strict YYYY-MM-DD.',
      });
    }
  }

  if (parsedFrom && parsedTo && diffDaysUtc(parsedFrom, parsedTo) < 0) {
    details.push({
      field: 'to',
      message: 'La date de fin (to) doit être supérieure ou égale à la date de début (from).',
    });
  }

  if (details.length > 0) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'La période sélectionnée pour le tableau de bord est invalide.',
      details
    );
  }

  const todayUtc = parseUtcDate(getTodayUtcString());
  const periodEndNextDay = new Date(parsedTo.getTime() + 24 * 60 * 60 * 1000);

  const [
    periodReservations,
    activeLateReturnsCount,
    allVehicles,
    allMaintenances,
  ] = await Promise.all([
    prisma.reservation.findMany({
      where: {
        startDate: { lte: parsedTo },
        endDate: { gte: parsedFrom },
      },
      select: {
        status: true,
        startDate: true,
        endDate: true,
        actualReturnDate: true,
        lateDays: true,
        penaltyAmount: true,
        totalPrice: true,
        amountPaid: true,
      },
    }),
    prisma.reservation.count({
      where: {
        status: 'EN_COURS',
        endDate: { lt: todayUtc },
      },
    }),
    prisma.vehicle.findMany({
      select: {
        status: true,
      },
    }),
    prisma.maintenance.findMany({
      select: {
        status: true,
        startDate: true,
        endDate: true,
        cost: true,
        createdAt: true,
      },
    }),
  ]);

  // 1. KPIs Réservations & Revenus
  const reservationsByStatus = {
    EN_ATTENTE: 0,
    CONFIRMEE: 0,
    EN_COURS: 0,
    TERMINEE: 0,
    REFUSEE: 0,
    ANNULEE: 0,
  };

  let completedLateReturnsCount = 0;
  let estimatedTotal = 0;
  let collectedTotal = 0;
  let penaltiesTotal = 0;
  let occupiedVehicleDays = 0;

  for (const r of periodReservations) {
    if (reservationsByStatus[r.status] !== undefined) {
      reservationsByStatus[r.status] += 1;
    }

    if (r.status === 'TERMINEE' && r.lateDays > 0) {
      completedLateReturnsCount += 1;
    }

    if (r.status !== 'REFUSEE' && r.status !== 'ANNULEE') {
      estimatedTotal += Number(r.totalPrice || 0);
      collectedTotal += Number(r.amountPaid || 0);
      penaltiesTotal += Number(r.penaltyAmount || 0);
    }

    if (r.status === 'CONFIRMEE' || r.status === 'EN_COURS' || r.status === 'TERMINEE') {
      const effectiveEnd =
        r.actualReturnDate && r.actualReturnDate > r.endDate ? r.actualReturnDate : r.endDate;
      const overlapStart = r.startDate > parsedFrom ? r.startDate : parsedFrom;
      const overlapEnd = effectiveEnd < parsedTo ? effectiveEnd : parsedTo;
      const overlapDays = Math.max(0, diffDaysUtc(overlapStart, overlapEnd));
      occupiedVehicleDays += overlapDays > 0 ? overlapDays : 1;
    }
  }

  estimatedTotal = roundAmount(estimatedTotal);
  collectedTotal = roundAmount(collectedTotal);
  penaltiesTotal = roundAmount(penaltiesTotal);
  const pendingTotal = roundAmount(Math.max(0, estimatedTotal - collectedTotal));

  // 2. KPIs Flotte
  const fleetByStatus = {
    DISPONIBLE: 0,
    LOUE: 0,
    MAINTENANCE: 0,
    ARCHIVE: 0,
  };

  for (const v of allVehicles) {
    if (fleetByStatus[v.status] !== undefined) {
      fleetByStatus[v.status] += 1;
    }
  }

  const totalActiveVehicles =
    fleetByStatus.DISPONIBLE + fleetByStatus.LOUE + fleetByStatus.MAINTENANCE;

  let occupancyRatePercent = 0;
  if (totalActiveVehicles > 0) {
    const periodDays = Math.max(1, diffDaysUtc(parsedFrom, parsedTo) + 1);
    const totalAvailableVehicleDays = totalActiveVehicles * periodDays;
    if (occupiedVehicleDays > 0) {
      occupancyRatePercent = Math.min(
        100,
        Number(((occupiedVehicleDays / totalAvailableVehicleDays) * 100).toFixed(1))
      );
    } else if (fleetByStatus.LOUE > 0) {
      occupancyRatePercent = Number(
        ((fleetByStatus.LOUE / totalActiveVehicles) * 100).toFixed(1)
      );
    }
  }

  // 3. KPIs Maintenances
  let reportedCount = 0;
  let upcomingCount = 0;
  let inProgressCount = 0;
  let totalMaintenanceCost = 0;

  for (const m of allMaintenances) {
    if (m.status === 'SIGNALEE') reportedCount += 1;
    if (m.status === 'PLANIFIEE') upcomingCount += 1;
    if (m.status === 'EN_COURS') inProgressCount += 1;

    if (m.status !== 'ANNULEE' && m.cost !== null && m.cost !== undefined) {
      const overlapsPeriod =
        m.startDate && m.endDate
          ? m.startDate <= parsedTo && m.endDate >= parsedFrom
          : m.createdAt >= parsedFrom && m.createdAt < periodEndNextDay;

      if (overlapsPeriod) {
        totalMaintenanceCost += Number(m.cost);
      }
    }
  }

  return res.status(200).json({
    period: {
      from: formatDateOnly(parsedFrom),
      to: formatDateOnly(parsedTo),
    },
    reservations: {
      total: periodReservations.length,
      byStatus: reservationsByStatus,
      activeLateReturnsCount,
      completedLateReturnsCount,
    },
    revenue: {
      estimatedTotal,
      collectedTotal,
      pendingTotal,
      penaltiesTotal,
    },
    fleet: {
      totalActiveVehicles,
      byStatus: fleetByStatus,
      occupancyRatePercent,
    },
    maintenances: {
      reportedCount,
      upcomingCount,
      inProgressCount,
      totalCost: roundAmount(totalMaintenanceCost),
    },
  });
}

module.exports = {
  getDashboardStats,
};
