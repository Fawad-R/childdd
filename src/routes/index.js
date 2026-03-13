// ============================================================================
// MAIN ROUTES FILE
// ============================================================================

// routes/index.js
const express = require('express');
const router = express.Router();

// Import route modules
const authRoutes = require('./auth.routes');
const superadminRoutes = require('./superadmin');
const adminRoutes = require('./admin');
const staffRoutes = require('./staff');
const parentRoutes = require('./parent');
const sharedRoutes = require('./shared');
const uploadRoutes = require('./upload.routes');
const paymentRoutes = require('./payment.routes');
const invoiceRoutes = require('./parent/invoice.routes');
const profileRoutes = require('./profile.routes');
const supportRoutes = require('./support.routes');
const notificationRoutes = require('./notifcation.routes');
const tenantNotificationRoutes = require('./superadmin/tenant.notification.routes');
const policyRoutes = require('./policy.routes');
const { auditLogger } = require('../middlewares/auditLogger');

// Public routes
router.use('/auth', authRoutes);
// router.use(auditLogger);

// Protected routes
router.use('/superadmin', superadminRoutes);
router.use('/admin', adminRoutes);
router.use('/staff', staffRoutes);
router.use('/parent', parentRoutes);
router.use('/shared', sharedRoutes);
router.use('/upload', uploadRoutes);
// router.use('/parent/payments', paymentRoutes);
// router.use('/parent/invoices', invoiceRoutes);
router.use('/payments', paymentRoutes);
router.use('/invoices', invoiceRoutes);
router.use('/profile', profileRoutes);
router.use('/support', supportRoutes);
// router.use('/tenant/notifications', notificationRoutes);
router.use('/tenant/notifications', tenantNotificationRoutes);
router.use('/policy', policyRoutes);

module.exports = router;
