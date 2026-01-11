
// ============================================================================
// ADMIN ROUTES
// ============================================================================

// routes/admin/index.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');
const settingRoutes = require('./settings.routes');
const { tenantIsolation } = require('../../middlewares/tenantIsolation');

// Apply middleware
router.use(authenticate);
router.use(authorize('admin'));
router.use(tenantIsolation);

// Mount sub-routes
// router.use('/dashboard', dashboardRoutes);
// router.use('/staff', staffRoutes);
// router.use('/children', childrenRoutes);
// router.use('/classrooms', classroomRoutes);
// router.use('/user', userRoutes);
// router.use('/event', eventRoutes);
// router.use('/lesson', lessonPlanRoutes);
router.use('/setting', settingRoutes);

// router.use('/attendance', attendanceRoutes);
// router.use('/billing', billingRoutes);
// router.use('/messages', messageRoutes);
// router.use('/reports', reportRoutes);
// router.use('/events', eventRoutes);

module.exports = router;
