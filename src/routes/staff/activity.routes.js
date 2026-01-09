
// routes/staff/activity.routes.js
const express = require('express');
const router = express.Router();
const activityController = require('../../controllers/staff/activity.controller');

// router.get('/child/:childId', activityController.getChildActivities);
router.get('/today', activityController.getTodayActivities);
router.post('/', activityController.createActivityLog);
// router.put('/:id', activityController.updateActivityLog);
// router.delete('/:id', activityController.deleteActivityLog);

module.exports = router;
