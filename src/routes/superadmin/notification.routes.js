// routes/superadmin/notification.routes.js
const express = require('express');
const router = express.Router();
const notificationController = require('../../controllers/superadmin/notification.controller');

router.post('/', notificationController.createNotification); // Create
router.get('/', notificationController.getNotifications); // List with filters
router.get('/:id', notificationController.getNotificationById); // Single
router.patch('/:id/read', notificationController.markAsRead); // Mark read
router.delete('/:id', notificationController.deleteNotification); // Delete
router.post('/send', notificationController.sendNotification); // Delete

module.exports = router;