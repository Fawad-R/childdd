

// routes/parent/child.routes.js
const express = require('express');
const router = express.Router();
const childController = require('../../controllers/parent/child.controller');

router.get('/', childController.getMyChildren);
// router.get('/:id', childController.getChildDetails);
router.get('/:id/daily-log', childController.getDailyLog);
router.get('/:id/attendance', childController.getAttendanceHistory);
// router.get('/:id/incidents', childController.getIncidents);
// router.get('/:id/activities', childController.getActivities);

module.exports = router;
