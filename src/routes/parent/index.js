
// routes/parent/index.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');
const { tenantIsolation } = require('../../middlewares/tenantIsolation');
// Sub-routes
// const dashboardRoutes = require('./dashboard.routes');
const childRoutes = require('./child.routes');
// const childrenRoutes = require('../admin/children.routes');
const appointmentRoutes = require('./appointment.routes');
// const billingRoutes = require('./billing.routes');
// const messageRoutes = require('./message.routes');
const enrollmentRoutes = require('./enrollment.routes');

const attendanceRoutes = require('../staff/attendance.routes');
const activityRoutes = require('../staff/activity.routes');
const incidentRoutes = require('./incident.routes');
const chatRoutes = require('../admin/chat.routes');


// Apply middleware
router.use(authenticate);
router.use(authorize('parent', 'admin'));
router.use(tenantIsolation);

// Mount sub-routes
// router.use('/dashboard', dashboardRoutes);
router.use('/children', childRoutes);
// router.use('/children', childrenRoutes);
router.use('/appointment', appointmentRoutes);

// router.use('/billing', billingRoutes);
// router.use('/messages', messageRoutes);
router.use('/enrollments', enrollmentRoutes);

router.use('/attendance', attendanceRoutes);
router.use('/activities', activityRoutes);
router.use('/incidents', incidentRoutes);
router.use('/chat', chatRoutes);


module.exports = router;