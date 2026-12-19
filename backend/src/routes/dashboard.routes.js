const express = require('express');
const dashboardController = require('../controllers/dashboard.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/stats', authenticate, authorize('ADMIN'), dashboardController.getDashboardStats);

module.exports = router;
