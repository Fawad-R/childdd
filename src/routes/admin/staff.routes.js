
// routes/admin/staff.routes.js
const express = require('express');
const router = express.Router();
const staffController = require('../../controllers/admin/staff.controller');
const trackOnboarding = require('../../middlewares/onboardingTracker');
// /:id
router.post('/attendance', staffController.markStaffAttendance);
router.get('/', staffController.getAllStaff);
router.get('/:id', staffController.getStaffById);
router.post('/',trackOnboarding, staffController.createStaff);
router.put('/:id', staffController.updateStaff);
router.delete('/:id', staffController.deleteStaff);
// router.patch('/:id/status', staffController.updateStaffStatus);
// router.get('/:id/attendance', staffController.getStaffAttendance);
// router.post('/:id/assign-classroom', staffController.assignClassroom);

module.exports = router;
