// routes/staff/index.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');
const { tenantIsolation } = require('../../middlewares/tenantIsolation');

// // Sub-routes
// const dashboardRoutes = require('./dashboard.routes');
const attendanceRoutes = require('./attendance.routes');
const activityRoutes = require('./activity.routes');
const incidentRoutes = require('./incident.routes');
// const childrenRoutes = require('../admin/children.routes');
const childrenRoutes = require('./children.routes');
// const messageRoutes = require('./message.routes');

const timeTrackingRoutes = require('./timeTracking.routes');
const reportRouter = require('./report.routes');

// const classroomRoutes = require('../admin/classroom.routes');
const classroomRoutes = require('./classroom.routes');
const chatRoutes = require('../admin/chat.routes');


// Apply middleware
router.use(authenticate);
router.use(authorize('staff', 'admin'));
router.use(tenantIsolation);

// Mount sub-routes
// router.use('/dashboard', dashboardRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/activities', activityRoutes);
router.use('/incidents', incidentRoutes);
router.use('/children', childrenRoutes);

// router.use('/messages', messageRoutes);
router.use('/time-tracking', timeTrackingRoutes);
router.use('/reports', reportRouter);
router.use('/classrooms', classroomRoutes);
router.use('/chat', chatRoutes);

module.exports = router;
