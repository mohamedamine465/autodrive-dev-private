const express = require('express');
const vehicleController = require('../controllers/vehicle.controller');
const { optionalAuthenticate } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/', optionalAuthenticate, vehicleController.listVehicles);
router.get('/:id/availability', optionalAuthenticate, vehicleController.getVehicleAvailability);
router.get('/:id', optionalAuthenticate, vehicleController.getVehicleById);

module.exports = router;
