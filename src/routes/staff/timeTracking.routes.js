
// ============================================================================
// STAFF ROUTES
// ============================================================================



const express = require('express');
const router = express.Router();
const timeTrackingController = require('../../controllers/staff/timeTracking.controller');
// const { authMiddleware } = require('../../middlewares/auth');

// router.use(authMiddleware);

router.post('/clock-in', timeTrackingController.clockIn);       // Clock In
router.post('/clock-out', timeTrackingController.clockOut);     // Clock Out
router.get('/timesheet', timeTrackingController.getTimesheet);  // Get Timesheet History
router.get('/timesheet/month', timeTrackingController.getTimesheetLast40Days);  // Get Timesheet History
router.get('/admin/timesheet', timeTrackingController.getTimesheetAdmin);  // Get Timesheet History
router.get('/admin/timesheet/all', timeTrackingController.getTimesheetAll);  // Get Timesheet History
router.delete('/:id', timeTrackingController.deleteTimesheet);  // Delete entry

module.exports = router;

