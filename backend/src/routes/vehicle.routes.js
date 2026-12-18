const express = require('express');
const vehicleController = require('../controllers/vehicle.controller');
const {
  authenticate,
  optionalAuthenticate,
  authorize,
} = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/', optionalAuthenticate, vehicleController.listVehicles);
router.get('/:id/availability', optionalAuthenticate, vehicleController.getVehicleAvailability);
router.get('/:id', optionalAuthenticate, vehicleController.getVehicleById);

router.post('/', authenticate, authorize('ADMIN'), vehicleController.createVehicle);
router.patch('/:id/archive', authenticate, authorize('ADMIN'), vehicleController.archiveVehicle);
router.patch('/:id', authenticate, authorize('ADMIN'), vehicleController.updateVehicle);

module.exports = router;
