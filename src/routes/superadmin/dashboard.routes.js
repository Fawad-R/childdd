// routes/superadmin/dashboard.routes.js
const express = require('express');
const router = express.Router();
const dashboardController = require('../../controllers/superadmin/dashboard.controller');
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');

// Apply authentication and authorization to all routes
router.use(authenticate);
router.use(authorize('superadmin'));

// Get all dashboard data in one call (RECOMMENDED - most efficient)
router.get('/all', dashboardController.getAllDashboardData);

// Individual endpoints (if you need them separately)
router.get('/stats', dashboardController.getDashboardStats);
router.get('/revenue', dashboardController.getMonthlyRevenue);
router.get('/growth', dashboardController.getDaycareGrowth);

module.exports = router;