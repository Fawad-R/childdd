const express = require('express');
const router = express.Router();
const lessonController = require('../../controllers/admin/lessonPlan.controller');

// CRUD
router.post('/', lessonController.createLessonPlan);
router.get('/', lessonController.getLessonPlans);
router.get('/:id', lessonController.getLessonPlanById);
router.put('/:id', lessonController.updateLessonPlan);
router.delete('/:id', lessonController.deleteLessonPlan);

module.exports = router;
