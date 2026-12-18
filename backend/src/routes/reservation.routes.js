const express = require('express');
const reservationController = require('../controllers/reservation.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.post('/quote', reservationController.calculateQuote);
router.post('/', authenticate, authorize('CLIENT'), reservationController.createReservation);

module.exports = router;
