
// routes/admin/classroom.routes.js
const express = require('express');
const router = express.Router();
const classroomController = require('../../controllers/admin/classroom.controller');
const trackOnboarding = require('../../middlewares/onboardingTracker');

router.get('/', classroomController.getAllClassrooms);
router.get('/:id', classroomController.getClassroomById);
router.post('/',trackOnboarding, classroomController.createClassroom);
router.put('/:id', classroomController.updateClassroom);
router.delete('/:id', classroomController.deleteClassroom);
// router.get('/:id/children', classroomController.getClassroomChildren);
// router.get('/:id/staff', classroomController.getClassroomStaff);

module.exports = router;