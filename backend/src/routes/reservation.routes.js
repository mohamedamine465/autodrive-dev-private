const express = require('express');
const reservationController = require('../controllers/reservation.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.post('/quote', reservationController.calculateQuote);
router.post('/', authenticate, authorize('CLIENT'), reservationController.createReservation);
router.get('/', authenticate, reservationController.listReservations);
router.get('/:id/pdf', authenticate, reservationController.downloadReservationPdf);
router.get('/:id', authenticate, reservationController.getReservationById);
router.patch('/:id/cancel', authenticate, reservationController.cancelReservation);
router.patch(
  '/:id/validate',
  authenticate,
  authorize('AGENT', 'ADMIN'),
  reservationController.validateReservation
);
router.patch(
  '/:id/checkout',
  authenticate,
  authorize('AGENT', 'ADMIN'),
  reservationController.checkOutReservation
);
router.patch(
  '/:id/checkin',
  authenticate,
  authorize('AGENT', 'ADMIN'),
  reservationController.checkInReservation
);
router.patch(
  '/:id/payment',
  authenticate,
  authorize('AGENT', 'ADMIN'),
  reservationController.updateReservationPayment
);

module.exports = router;
