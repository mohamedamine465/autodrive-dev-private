const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  doRangesOverlap,
  hasScheduleConflict,
  validateReservationDates,
  computePricingBreakdown,
  isValidStatusTransition,
  evaluateCancellationEligibility,
  calculateLatePenalty,
  isValidCheckOutMileage,
  isValidCheckInMileage,
} = require('../src/utils/businessRules');

describe('Règles Métier AutoDrive (RG-01 à RG-07)', () => {
  describe('RG-01 — Détection de chevauchement de créneaux', () => {
    it('détecte un chevauchement total (créneau identique ou englobant)', () => {
      assert.equal(
        doRangesOverlap('2026-12-20', '2026-12-25', '2026-12-20', '2026-12-25'),
        true
      );
      assert.equal(
        doRangesOverlap('2026-12-18', '2026-12-28', '2026-12-21', '2026-12-23'),
        true
      );
    });

    it('détecte un chevauchement partiel au début ou à la fin', () => {
      assert.equal(
        doRangesOverlap('2026-12-18', '2026-12-22', '2026-12-20', '2026-12-25'),
        true
      );
      assert.equal(
        doRangesOverlap('2026-12-23', '2026-12-27', '2026-12-20', '2026-12-25'),
        true
      );
    });

    it('détecte un chevauchement lorsque les bornes sont égales (A_end === B_start ou A_start === B_end)', () => {
      assert.equal(
        doRangesOverlap('2026-12-18', '2026-12-20', '2026-12-20', '2026-12-23'),
        true
      );
      assert.equal(
        doRangesOverlap('2026-12-23', '2026-12-26', '2026-12-20', '2026-12-23'),
        true
      );
    });

    it('autorise des créneaux strictement disjoints', () => {
      assert.equal(
        doRangesOverlap('2026-12-15', '2026-12-19', '2026-12-20', '2026-12-24'),
        false
      );
      assert.equal(
        doRangesOverlap('2026-12-25', '2026-12-28', '2026-12-20', '2026-12-24'),
        false
      );
    });

    it('vérifie une liste de créneaux bloqués (réservations et maintenances)', () => {
      const blocked = [
        { startDate: '2026-12-10', endDate: '2026-12-12', reason: 'RESERVATION' },
        { startDate: '2026-12-20', endDate: '2026-12-22', reason: 'MAINTENANCE' },
      ];
      assert.equal(hasScheduleConflict('2026-12-13', '2026-12-19', blocked), false);
      assert.equal(hasScheduleConflict('2026-12-21', '2026-12-24', blocked), true);
    });
  });

  describe('RG-02 — Cohérence des dates de réservation', () => {
    const today = '2026-12-19';

    it('accepte une période valide à partir d’aujourd’hui avec durée >= 1 jour', () => {
      const res = validateReservationDates('2026-12-19', '2026-12-22', today);
      assert.equal(res.valid, true);
      assert.equal(res.daysCount, 3);
      assert.equal(res.errors.length, 0);
    });

    it('refuse une date de début dans le passé (startDate < today)', () => {
      const res = validateReservationDates('2026-12-18', '2026-12-21', today);
      assert.equal(res.valid, false);
      assert.equal(res.errors[0].field, 'startDate');
    });

    it('refuse une durée nulle ou négative (endDate <= startDate)', () => {
      const sameDay = validateReservationDates('2026-12-20', '2026-12-20', today);
      assert.equal(sameDay.valid, false);

      const inverted = validateReservationDates('2026-12-22', '2026-12-20', today);
      assert.equal(inverted.valid, false);
    });

    it('refuse des formats calendaires invalides (ex. 2026-02-31)', () => {
      const invalidCalendar = validateReservationDates('2026-02-31', '2026-03-03', '2026-02-01');
      assert.equal(invalidCalendar.valid, false);
    });
  });

  describe('RG-03 — Calcul du devis et snapshots tarifaires', () => {
    it('calcule correctement le tarif véhicule sans options', () => {
      const quote = computePricingBreakdown(400, 4, []);
      assert.equal(quote.baseVehiclePrice, 1600);
      assert.equal(quote.optionsTotal, 0);
      assert.equal(quote.totalPrice, 1600);
    });

    it('combine correctement les options PER_DAY et FIXED', () => {
      const options = [
        { id: 1, name: 'GPS Navigation', price: 30, pricingType: 'PER_DAY' },
        { id: 2, name: 'Siège bébé', price: 60, pricingType: 'FIXED' },
        { id: 4, name: 'Assurance confort+', price: 80, pricingType: 'PER_DAY' },
      ];
      const quote = computePricingBreakdown(400, 3, options);

      // Véhicule : 400 * 3 = 1200
      // GPS : 30 * 3 = 90 | Siège bébé : 60 | Assurance : 80 * 3 = 240 => optionsTotal = 390
      assert.equal(quote.baseVehiclePrice, 1200);
      assert.equal(quote.options[0].subtotal, 90);
      assert.equal(quote.options[1].subtotal, 60);
      assert.equal(quote.options[2].subtotal, 240);
      assert.equal(quote.optionsTotal, 390);
      assert.equal(quote.totalPrice, 1590);
    });
  });

  describe('RG-04 — Éligibilité à l’annulation client', () => {
    const fixedNow = Date.parse('2026-12-19T12:00:00Z');

    it('autorise toujours l’annulation d’une réservation EN_ATTENTE même proche du départ', () => {
      const res = evaluateCancellationEligibility({
        status: 'EN_ATTENTE',
        role: 'CLIENT',
        startDate: '2026-12-19',
        nowMs: fixedNow,
      });
      assert.equal(res.allowed, true);
    });

    it('autorise l’annulation CLIENT d’une réservation CONFIRMEE si startDate est à >= 24 h', () => {
      const res = evaluateCancellationEligibility({
        status: 'CONFIRMEE',
        role: 'CLIENT',
        startDate: '2026-12-21', // 2026-12-21T00:00:00Z est à 36 h de fixedNow
        nowMs: fixedNow,
      });
      assert.equal(res.allowed, true);
    });

    it('refuse l’annulation CLIENT d’une réservation CONFIRMEE à moins de 24 h du départ', () => {
      const res = evaluateCancellationEligibility({
        status: 'CONFIRMEE',
        role: 'CLIENT',
        startDate: '2026-12-20', // 2026-12-20T00:00:00Z est à 12 h de fixedNow (< 24 h)
        nowMs: fixedNow,
      });
      assert.equal(res.allowed, false);
      assert.equal(res.code, 'CANCELLATION_WINDOW_EXPIRED');
    });

    it('autorise un AGENT ou ADMIN à annuler une réservation CONFIRMEE à moins de 24 h', () => {
      const res = evaluateCancellationEligibility({
        status: 'CONFIRMEE',
        role: 'AGENT',
        startDate: '2026-12-20',
        nowMs: fixedNow,
      });
      assert.equal(res.allowed, true);
    });

    it('refuse l’annulation d’une réservation EN_COURS ou TERMINEE', () => {
      const ongoing = evaluateCancellationEligibility({
        status: 'EN_COURS',
        role: 'CLIENT',
        startDate: '2026-12-25',
        nowMs: fixedNow,
      });
      assert.equal(ongoing.allowed, false);
      assert.equal(ongoing.code, 'INVALID_TRANSITION');
    });
  });

  describe('RG-05 — Calcul des pénalités de retard (+20 % / jour)', () => {
    it('retourne 0 pénalité si restitution à la date prévue ou en avance', () => {
      const onTime = calculateLatePenalty({
        endDate: '2026-12-23',
        actualReturnDate: '2026-12-23',
        dailyPriceSnapshot: 400,
        basePrice: 1350,
      });
      assert.deepEqual(onTime, {
        lateDays: 0,
        penaltyAmount: 0,
        totalPrice: 1350,
      });

      const early = calculateLatePenalty({
        endDate: '2026-12-23',
        actualReturnDate: '2026-12-22',
        dailyPriceSnapshot: 400,
        basePrice: 1350,
      });
      assert.equal(early.lateDays, 0);
      assert.equal(early.penaltyAmount, 0);
      assert.equal(early.totalPrice, 1350);
    });

    it('calcule lateDays * dailyPriceSnapshot * 1.20 en cas de retard', () => {
      const late = calculateLatePenalty({
        endDate: '2026-12-23',
        actualReturnDate: '2026-12-25', // 2 jours de retard
        dailyPriceSnapshot: 400,
        basePrice: 1350,
      });
      // 2 * 400 * 1.20 = 960 => total = 1350 + 960 = 2310
      assert.deepEqual(late, {
        lateDays: 2,
        penaltyAmount: 960,
        totalPrice: 2310,
      });
    });
  });

  describe('RG-06 — Matrice des transitions de statuts', () => {
    it('autorise toutes les transitions légales du cycle de vie', () => {
      assert.equal(isValidStatusTransition('EN_ATTENTE', 'CONFIRMEE'), true);
      assert.equal(isValidStatusTransition('EN_ATTENTE', 'REFUSEE'), true);
      assert.equal(isValidStatusTransition('EN_ATTENTE', 'ANNULEE'), true);
      assert.equal(isValidStatusTransition('CONFIRMEE', 'EN_COURS'), true);
      assert.equal(isValidStatusTransition('CONFIRMEE', 'ANNULEE'), true);
      assert.equal(isValidStatusTransition('EN_COURS', 'TERMINEE'), true);
    });

    it('rejette les transitions illégales ou depuis un état final', () => {
      assert.equal(isValidStatusTransition('EN_ATTENTE', 'EN_COURS'), false);
      assert.equal(isValidStatusTransition('EN_ATTENTE', 'TERMINEE'), false);
      assert.equal(isValidStatusTransition('CONFIRMEE', 'REFUSEE'), false);
      assert.equal(isValidStatusTransition('CONFIRMEE', 'TERMINEE'), false);
      assert.equal(isValidStatusTransition('EN_COURS', 'ANNULEE'), false);
      assert.equal(isValidStatusTransition('TERMINEE', 'EN_COURS'), false);
      assert.equal(isValidStatusTransition('REFUSEE', 'CONFIRMEE'), false);
      assert.equal(isValidStatusTransition('ANNULEE', 'CONFIRMEE'), false);
    });
  });

  describe('RG-07 — Cohérence kilométrique au départ et au retour', () => {
    it('valide startMileage >= vehicle.mileage au check-out', () => {
      assert.equal(isValidCheckOutMileage(24500, 24500), true);
      assert.equal(isValidCheckOutMileage(24515, 24500), true);
      assert.equal(isValidCheckOutMileage(24499, 24500), false);
      assert.equal(isValidCheckOutMileage(24500.5, 24500), false);
    });

    it('valide endMileage >= startMileage au check-in', () => {
      assert.equal(isValidCheckInMileage(24500, 24500), true);
      assert.equal(isValidCheckInMileage(25120, 24500), true);
      assert.equal(isValidCheckInMileage(24400, 24500), false);
      assert.equal(isValidCheckInMileage(-10, 0), false);
    });
  });
});
