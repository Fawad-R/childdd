// routes/superadmin/index.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');

// Sub-routes
const tenantRoutes = require('./tenant.routes');
const daycareApprovalRoutes = require('./daycareApproval.routes');
const billingRoutes = require('./billing.routes');
// const userManagementRoutes = require('./userManagement.routes');
const analyticsRoutes = require('./analytics.routes');
const supportRoutes = require('./support.routes');
const notificationRoutes = require('./notification.routes');
const platformSettingsRoutes = require('./platform.routes');
const auditRoutes = require('./audit.routes');
const systemHealthRoutes = require('./systemHealth.routes');

// Apply authentication and authorization
router.use(authenticate);
router.use(authorize('superadmin'));

// Mount sub-routes
router.use('/tenants', tenantRoutes);
router.use('/daycare-approvals', daycareApprovalRoutes);
router.use('/billing', billingRoutes);
router.use('/tickets', supportRoutes);
router.use('/notification', notificationRoutes);
router.use('/platform', platformSettingsRoutes);
router.use('/audit', auditRoutes);
// router.use('/users', userManagementRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/system-health', systemHealthRoutes);

module.exports = router;
