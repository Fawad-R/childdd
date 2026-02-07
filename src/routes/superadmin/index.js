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
const tenantNotificationRoutes = require('./tenant.notification.routes');
const platformSettingsRoutes = require('./platform.routes');
const auditRoutes = require('./audit.routes');
const userRoutes = require('./user.routes');
const systemHealthRoutes = require('./systemHealth.routes');
const featureRoutes = require('./feature.routes');
const reportsRoutes = require('./reports.routes');
const complianceRoutes = require('./compliance.routes');
const onboardingRoutes = require('./onboarding.routes');
const dashboardRoutes = require('./dashboard.routes');
const invoicesRoutes = require('./invoice.routes');


// Apply authentication and authorization
router.use(authenticate);
router.use(authorize('superadmin'));

// Mount sub-routes
router.use('/tenants', tenantRoutes);
router.use('/daycare-approvals', daycareApprovalRoutes);
router.use('/billing', billingRoutes);
router.use('/support', supportRoutes);
router.use('/notification', notificationRoutes);
router.use('/platform', platformSettingsRoutes);
router.use('/audit', auditRoutes);
router.use('/user', userRoutes);
// router.use('/user', userRoutes);
router.use('/tenant/notifications', tenantNotificationRoutes);
// router.use('/users', userManagementRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/system-health', systemHealthRoutes);
router.use('/features', featureRoutes);
router.use('/reports', reportsRoutes);
router.use('/compliance', complianceRoutes);
router.use('/onboarding', onboardingRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/invoices', invoicesRoutes);

module.exports = router;
