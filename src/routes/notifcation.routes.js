const express = require('express');
const router = express.Router();
const controller = require('../controllers/notification.controller');
const { authenticate } = require('../middlewares/auth');

router.use(authenticate);

// Logged-in user's notifications only
router.get('/', controller.getMyNotifications);
router.get('/me/stats', controller.getMyNotificationStats);

router.patch('/:id/read', controller.markAsRead);
router.patch('/read-all', controller.markAllAsRead);
router.delete('/:id', controller.deleteNotification);

module.exports = router;