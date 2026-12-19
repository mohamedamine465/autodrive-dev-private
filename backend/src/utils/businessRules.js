const {
  parseUtcDate,
  formatDateOnly,
  diffDaysUtc,
  getTodayUtcString,
} = require('./dateUtils');

const MS_24_HOURS = 24 * 60 * 60 * 1000;
const LATE_PENALTY_MULTIPLIER = 1.2;

const ALLOWED_RESERVATION_TRANSITIONS = Object.freeze({
  EN_ATTENTE: ['CONFIRMEE', 'REFUSEE', 'ANNULEE'],
  CONFIRMEE: ['EN_COURS', 'ANNULEE'],
  EN_COURS: ['TERMINEE'],
  TERMINEE: [],
  REFUSEE: [],
  ANNULEE: [],
});

function roundAmount(value) {
  return Number(Number(value || 0).toFixed(2));
}

function toUtcDate(value) {
  if (value instanceof Date) {
    return parseUtcDate(formatDateOnly(value));
  }
  return parseUtcDate(value);
}

// RG-01 : Détection de chevauchement entre deux créneaux [startA, endA] et [startB, endB]
function doRangesOverlap(startA, endA, startB, endB) {
  const aStart = toUtcDate(startA);
  const aEnd = toUtcDate(endA);
  const bStart = toUtcDate(startB);
  const bEnd = toUtcDate(endB);

  if (!aStart || !aEnd || !bStart || !bEnd) {
    return false;
  }

  return aStart.getTime() <= bEnd.getTime() && aEnd.getTime() >= bStart.getTime();
}

function hasScheduleConflict(startDate, endDate, blockedRanges = []) {
  return blockedRanges.some((range) =>
    doRangesOverlap(startDate, endDate, range.startDate, range.endDate)
  );
}

// RG-02 : Cohérence des dates (startDate >= today, endDate > startDate, min 1 jour)
function validateReservationDates(startDateStr, endDateStr, todayStr = getTodayUtcString()) {
  const errors = [];
  const parsedStart = parseUtcDate(startDateStr);
  const parsedEnd = parseUtcDate(endDateStr);

  if (!parsedStart) {
    errors.push({
      field: 'startDate',
      message: 'La date de début doit être au format YYYY-MM-DD valide.',
    });
  } else if (todayStr && formatDateOnly(parsedStart) < todayStr) {
    errors.push({
      field: 'startDate',
      message: 'La date de début ne peut pas être antérieure à la date d’aujourd’hui (RG-02).',
    });
  }

  if (!parsedEnd) {
    errors.push({
      field: 'endDate',
      message: 'La date de fin doit être au format YYYY-MM-DD valide.',
    });
  }

  let daysCount = 0;
  if (parsedStart && parsedEnd) {
    daysCount = diffDaysUtc(parsedStart, parsedEnd);
    if (daysCount < 1) {
      errors.push({
        field: 'endDate',
        message: 'La date de fin doit être strictement supérieure à la date de début (RG-02).',
      });
    }
  }

  return {
    valid: errors.length === 0,
    parsedStart,
    parsedEnd,
    daysCount: errors.length === 0 ? daysCount : 0,
    errors,
  };
}

// RG-03 : Calcul du devis détaillé (tarif journalier × jours + options PER_DAY / FIXED)
function computePricingBreakdown(dailyPriceNumber, daysCount, activeOptions = []) {
  const daily = Number(dailyPriceNumber);
  const baseVehiclePrice = roundAmount(daily * daysCount);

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

// RG-06 : Matrice de transitions de statuts de réservation
function isValidStatusTransition(currentStatus, targetStatus) {
  const allowed = ALLOWED_RESERVATION_TRANSITIONS[currentStatus];
  if (!Array.isArray(allowed)) {
    return false;
  }
  return allowed.includes(targetStatus);
}

// RG-04 : Éligibilité à l'annulation d'une réservation selon le statut, le rôle et le délai de 24 h
function evaluateCancellationEligibility({
  status,
  role = 'CLIENT',
  startDate,
  nowMs = Date.now(),
}) {
  if (!isValidStatusTransition(status, 'ANNULEE')) {
    return {
      allowed: false,
      code: 'INVALID_TRANSITION',
      message: `Impossible d’annuler une réservation ayant le statut ${status} (RG-06).`,
    };
  }

  if (status === 'CONFIRMEE' && role === 'CLIENT') {
    const parsedStart = toUtcDate(startDate);
    if (!parsedStart || parsedStart.getTime() - nowMs < MS_24_HOURS) {
      return {
        allowed: false,
        code: 'CANCELLATION_WINDOW_EXPIRED',
        message:
          'Une réservation confirmée ne peut plus être annulée à moins de 24 heures du départ (RG-04). Veuillez contacter l’agence.',
      };
    }
  }

  return {
    allowed: true,
    code: null,
    message: null,
  };
}

// RG-05 : Calcul des pénalités de retard (+20 % par jour supplémentaire)
function calculateLatePenalty({
  endDate,
  actualReturnDate,
  dailyPriceSnapshot,
  basePrice,
}) {
  const parsedEnd = toUtcDate(endDate);
  const parsedReturn = toUtcDate(actualReturnDate);

  const diffFromEnd =
    parsedEnd && parsedReturn ? diffDaysUtc(parsedEnd, parsedReturn) : 0;
  const lateDays = diffFromEnd > 0 ? diffFromEnd : 0;
  const daily = Number(dailyPriceSnapshot || 0);
  const penaltyAmount =
    lateDays > 0 ? roundAmount(lateDays * daily * LATE_PENALTY_MULTIPLIER) : 0;
  const totalPrice = roundAmount(Number(basePrice || 0) + penaltyAmount);

  return {
    lateDays,
    penaltyAmount,
    totalPrice,
  };
}

// RG-07 : Cohérence kilométrique au départ (check-out) et au retour (check-in)
function isValidCheckOutMileage(startMileage, currentVehicleMileage) {
  return (
    typeof startMileage === 'number' &&
    Number.isInteger(startMileage) &&
    startMileage >= 0 &&
    startMileage >= Number(currentVehicleMileage)
  );
}

function isValidCheckInMileage(endMileage, startMileage) {
  return (
    typeof endMileage === 'number' &&
    Number.isInteger(endMileage) &&
    endMileage >= 0 &&
    endMileage >= Number(startMileage)
  );
}

module.exports = {
  MS_24_HOURS,
  LATE_PENALTY_MULTIPLIER,
  ALLOWED_RESERVATION_TRANSITIONS,
  roundAmount,
  doRangesOverlap,
  hasScheduleConflict,
  validateReservationDates,
  computePricingBreakdown,
  isValidStatusTransition,
  evaluateCancellationEligibility,
  calculateLatePenalty,
  isValidCheckOutMileage,
  isValidCheckInMileage,
};
