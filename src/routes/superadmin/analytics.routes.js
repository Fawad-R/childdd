
// routes/superadmin/analytics.routes.js
const express = require('express');
const router = express.Router();
const analyticsController = require('../../controllers/superadmin/analytics.controller');

router.get('/dashboard', analyticsController.getDashboardStats);
router.get('/revenue', analyticsController.getRevenueAnalytics);
router.get('/tenants/growth', analyticsController.getTenantGrowth);
// router.get('/usage', analyticsController.getSystemUsage);

module.exports = router;
