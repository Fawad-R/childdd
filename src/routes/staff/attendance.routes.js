
// routes/staff/attendance.routes.js
const express = require('express');
const router = express.Router();
const attendanceController = require('../../controllers/staff/attendance.controller');

router.get('/today', attendanceController.getTodayAttendance);
// router.get('/child/:childId', attendanceController.getChildAttendance);
router.post('/check-in', attendanceController.checkIn);
router.post('/check-out', attendanceController.checkOut);
// router.put('/:id', attendanceController.updateAttendance);

module.exports = router;
