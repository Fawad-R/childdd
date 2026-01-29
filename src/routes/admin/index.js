
// ============================================================================
// ADMIN ROUTES
// ============================================================================

// routes/admin/index.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');
const { tenantIsolation } = require('../../middlewares/tenantIsolation');

// Sub-routes
// const dashboardRoutes = require('./dashboard.routes');
const staffRoutes = require('./staff.routes');
const childrenRoutes = require('./children.routes');
const classroomRoutes = require('./classroom.routes');
const userRoutes = require('./user.routes');
const eventRoutes = require('./event.routes');
const lessonPlanRoutes = require('./lessonPlan.routes');
const chatRoutes = require('./chat.routes');
const planRoutes = require('./plan.routes');
const adminInvoiceRoutes = require('./admin.invoices.routes');
const tenantBillingRoutes = require('./tenantBilling.routes');
// const attendanceRoutes = require('./attendance.routes');
// const billingRoutes = require('./billing.routes');
// const messageRoutes = require('./message.routes');
// const reportRoutes = require('./report.routes');
// const eventRoutes = require('./event.routes');

// Apply middleware
router.use(authenticate);
router.use(authorize('admin'));
router.use(tenantIsolation);

// Mount sub-routes
// router.use('/dashboard', dashboardRoutes);
router.use('/staff', staffRoutes);
router.use('/children', childrenRoutes);
router.use('/classrooms', classroomRoutes);
router.use('/user', userRoutes);
router.use('/event', eventRoutes);
router.use('/lesson', lessonPlanRoutes);
router.use('/chat', chatRoutes);
router.use('/billing-plans', planRoutes);
router.use('/invoices', adminInvoiceRoutes);
router.use('/tenant', tenantBillingRoutes);
// router.use('/attendance', attendanceRoutes);
// router.use('/billing', billingRoutes);
// router.use('/messages', messageRoutes);
// router.use('/reports', reportRoutes);
// router.use('/events', eventRoutes);

module.exports = router;
