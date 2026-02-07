// routes/notification.routes.js
const express = require('express');
const router = express.Router();
const notificationController = require('../../controllers/superadmin/tenant.notification.controller');
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');

// Apply authentication
router.use(authenticate);

// Get my notifications
router.get('/', notificationController.getMyNotifications);

// Get stats
router.get('/stats', notificationController.getNotificationStats);

// Mark as read
router.patch('/:id/read', notificationController.markAsRead);

// Mark all as read
router.patch('/read-all', notificationController.markAllAsRead);

// Delete notification
router.delete('/:id', notificationController.deleteNotification);

// Clear all
router.delete('/', notificationController.clearAll);

// Send custom notification (super admin only)
router.post('/send', 
  authorize('superadmin'), 
  notificationController.sendCustomNotification
);

module.exports = router;