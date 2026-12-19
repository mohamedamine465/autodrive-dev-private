const express = require('express');
const maintenanceController = require('../controllers/maintenance.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/', authenticate, authorize('AGENT', 'ADMIN'), maintenanceController.listMaintenances);
router.post('/', authenticate, authorize('AGENT', 'ADMIN'), maintenanceController.createMaintenance);
router.patch('/:id', authenticate, authorize('ADMIN'), maintenanceController.updateMaintenance);

module.exports = router;
