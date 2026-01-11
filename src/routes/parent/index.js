
// routes/parent/index.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');
const { tenantIsolation } = require('../../middlewares/tenantIsolation');
// Sub-routes
// const dashboardRoutes = require('./dashboard.routes');
const childRoutes = require('./child.routes');
const appointmentRoutes = require('./appointment.routes');
// const billingRoutes = require('./billing.routes');
// const messageRoutes = require('./message.routes');
const enrollmentRoutes = require('./enrollment.routes');

// Apply middleware
router.use(authenticate);
router.use(authorize('parent', 'admin'));
router.use(tenantIsolation);

// Mount sub-routes
// router.use('/dashboard', dashboardRoutes);
router.use('/children', childRoutes);
router.use('/appointment', appointmentRoutes);
// router.use('/billing', billingRoutes);
// router.use('/messages', messageRoutes);
router.use('/enrollment', enrollmentRoutes);

module.exports = router;