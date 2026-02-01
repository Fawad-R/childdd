const express = require('express');
const router = express.Router();
const activityLogController = require('../../controllers/staff/activity.controller');

// CRUD Routes
router.post('/', activityLogController.createActivityLog);
router.get('/', activityLogController.getActivityLogs);
router.get('/activity-log', activityLogController.getActivityLogsParent);
router.get('/dashboard/activity-log', activityLogController.getActivityLogsParentDashboard);
router.get('/:id', activityLogController.getActivityLogById);
router.put('/:id', activityLogController.updateActivityLog);
router.delete('/:id', activityLogController.deleteActivityLog);

module.exports = router;
