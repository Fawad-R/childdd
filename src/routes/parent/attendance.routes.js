const express = require('express');
const router = express.Router();
const attendanceController = require('../../controllers/parent/attendance.controller');
// const { authMiddleware } = require('../../middlewares/auth'); // make sure tenantId is set

// router.use(authMiddleware);

router.post('/', attendanceController.createAttendance);           // Add attendance
router.get('/', attendanceController.getAttendance);               // Get attendance (by child/class/date)
router.put('/:id', attendanceController.updateAttendance);         // Update attendance
router.delete('/:id', attendanceController.deleteAttendance);      // Delete attendance
router.post('/mark-all-present', attendanceController.markAllPresent); // Mark all present for classroom/date

module.exports = router;
