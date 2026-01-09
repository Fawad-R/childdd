
// ============================================================================
// STAFF ROUTES
// ============================================================================



// routes/staff/timeTracking.routes.js
const express = require('express');
const router = express.Router();
const timeTrackingController = require('../../controllers/staff/timeTracking.controller');

router.post('/clock-in', timeTrackingController.clockIn);
router.post('/clock-out', timeTrackingController.clockOut);
router.post('/break/start', timeTrackingController.startBreak);
router.post('/break/end', timeTrackingController.endBreak);
router.get('/my-time', timeTrackingController.getMyTimeRecords);

module.exports = router;

