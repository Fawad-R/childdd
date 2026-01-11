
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
router.delete('/:id', timeTrackingController.deleteTimesheet);  // Delete entry

module.exports = router;

