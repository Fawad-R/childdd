// controllers/notification.controller.js
const NotificationService = require('../../services/tenant.notification.service');
    const Notification = require('../../models/TenantNotification');

const ApiError = require('../../utils/ApiError');

/**
 * Get current user's notifications
 */
exports.getMyNotifications = async (req, res, next) => {
  try {
    const { isRead, category, page, limit } = req.query;
    
    const result = await NotificationService.getUserNotifications(
      req.user._id,
      { isRead, category, page, limit }
    );
    
    res.json({
      success: true,
      data: result.notifications,
      unreadCount: result.unreadCount,
      pagination: result.pagination
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get notification stats
 */
exports.getNotificationStats = async (req, res, next) => {
  try {
    
    const [total, unread, recent24h] = await Promise.all([
      Notification.countDocuments({ recipientId: req.user._id }),
      Notification.countDocuments({ recipientId: req.user._id, isRead: false }),
      Notification.countDocuments({
        recipientId: req.user._id,
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      })
    ]);
    
    res.json({
      success: true,
      data: {
        total,
        unread,
        recent24h
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Mark notification as read
 */
exports.markAsRead = async (req, res, next) => {
  try {
    const notification = await NotificationService.markAsRead(
      req.params.id,
      req.user._id
    );
    
    if (!notification) {
      return next(new ApiError(404, 'Notification not found'));
    }
    
    res.json({
      success: true,
      message: 'Notification marked as read'
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Mark all as read
 */
exports.markAllAsRead = async (req, res, next) => {
  try {
    await NotificationService.markAllAsRead(req.user._id);
    
    res.json({
      success: true,
      message: 'All notifications marked as read'
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Delete notification
 */
exports.deleteNotification = async (req, res, next) => {
  try {
    await NotificationService.deleteNotification(
      req.params.id,
      req.user._id
    );
    
    res.json({
      success: true,
      message: 'Notification deleted'
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Clear all notifications
 */
exports.clearAll = async (req, res, next) => {
  try {
    await NotificationService.clearAll(req.user._id);
    
    res.json({
      success: true,
      message: 'All notifications cleared'
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Send custom notification (super admin only)
 */
exports.sendCustomNotification = async (req, res, next) => {
  try {
    const { recipientIds, title, message, category, type, actionUrl, actionText } = req.body;
    
    if (!recipientIds || !title || !message) {
      return next(new ApiError(400, 'recipientIds, title, and message are required'));
    }
    
    const User = require('../models/User');
    const users = await User.find({ _id: { $in: recipientIds } }).select('_id role');
    
    const notifications = await Promise.all(
      users.map(user =>
        NotificationService.sendToUser(user._id, user.role, {
          title,
          message,
          category: category || 'announcement',
          type: type || 'info',
          actionUrl,
          actionText
        })
      )
    );
    
    res.status(201).json({
      success: true,
      message: 'Notifications sent',
      count: notifications.length
    });
  } catch (err) {
    next(err);
  }
};