const express = require('express');
const reservationController = require('../controllers/reservation.controller');

const router = express.Router();

router.post('/quote', reservationController.calculateQuote);

module.exports = router;
