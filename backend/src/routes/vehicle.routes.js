const express = require('express');
const vehicleController = require('../controllers/vehicle.controller');
const { optionalAuthenticate } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/', optionalAuthenticate, vehicleController.listVehicles);

module.exports = router;
