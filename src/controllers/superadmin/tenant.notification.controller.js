// controllers/notification.controller.js
const NotificationService = require("../../services/tenant.notification.service");
const Notification = require("../../models/TenantNotification");
const User = require("../../models/User");

const ApiError = require("../../utils/ApiError");

/**
 * Get current user's notifications
 */
// exports.getMyNotifications = async (req, res, next) => {
//   try {
//     const { isRead, category, page, limit } = req.query;

//     const result = await NotificationService.getUserNotifications(
//       req.user._id,
//       { isRead, category, page, limit },
//     );

//     res.json({
//       success: true,
//       data: result.notifications,
//       unreadCount: result.unreadCount,
//       pagination: result.pagination,
//     });
//   } catch (err) {
//     next(err);
//   }
// };



// controllers/notification.controller.js
exports.getMyNotifications = async (req, res, next) => {
  try {
    const { isRead, category, page, limit } = req.query;

    const result = await NotificationService.getUserNotifications(
      req.user._id,
      { isRead, category, page, limit },
    );

    // 🔒 Filter out notifications for specific endpoints
    const filteredNotifications = result.notifications.filter(n => {
      // Only check error notifications
      if (n.category === 'error' && n.metadata && n.metadata.endpoint) {
        const endpoint = n.metadata.endpoint;

        // Exclude these endpoints
        const excludedEndpoints = [
          '/api/v1/auth/reset-password',
          '/api/v1/superadmin/billing/all'
        ];

        // Check if the notification endpoint starts with any excluded endpoint
        if (excludedEndpoints.some(e => endpoint.startsWith(e))) {
          return false;
        }
      }

      return true;
    });

    res.json({
      success: true,
      data: filteredNotifications,
      unreadCount: result.unreadCount, // keep as-is
      pagination: result.pagination,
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
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      }),
    ]);

    res.json({
      success: true,
      data: {
        total,
        unread,
        recent24h,
      },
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
      req.user._id,
    );

    if (!notification) {
      return next(new ApiError(404, "Notification not found"));
    }

    res.json({
      success: true,
      message: "Notification marked as read",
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
      message: "All notifications marked as read",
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
    await NotificationService.deleteNotification(req.params.id, req.user._id);

    res.json({
      success: true,
      message: "Notification deleted",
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
      message: "All notifications cleared",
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
    console.log('=== SEND NOTIF DEBUG ===');
    console.log('body:', JSON.stringify(req.body, null, 2));

    const {
      recipientType = "specific",
      recipientIds,
      roles,
      title,
      message,
      category = "announcement",
      type = "info",
      priority = "normal",
      actionUrl,
      actionText,
    } = req.body;

    console.log('recipientType:', recipientType);
    console.log('roles:', roles);
    console.log('recipientIds:', recipientIds);

    if (!title || !message) {
      return next(new ApiError(400, "title and message are required"));
    }

    let users = [];

    if (recipientType === "all") {
      users = await User.find({ role: { $ne: "superadmin" } }).select("_id role");
    } else if (recipientType === "role") {
      if (!roles || !roles.length) {
        return next(new ApiError(400, 'roles array is required for recipientType "role"'));
      }
      users = await User.find({ role: { $in: roles } }).select("_id role");
    } else {
      if (!recipientIds || !recipientIds.length) {
        return next(new ApiError(400, 'recipientIds array is required'));
      }
      users = await User.find({ _id: { $in: recipientIds } }).select("_id role");
    }

    console.log('users found:', users);
    console.log('users length:', users?.length);

    if (!users || !users.length) {
      return res.status(200).json({ success: true, message: "No recipients found", count: 0 });
    }

    // Send one at a time to find which user breaks it
    const notifications = [];
    for (const user of users) {
      console.log('Sending to user:', user._id, 'role:', user.role);
      try {
        const n = await NotificationService.sendToUser(user._id, user.role, {
          title, message, category, type, priority, actionUrl, actionText,
        });
        notifications.push(n);
        console.log('✅ Success for:', user._id);
      } catch (userErr) {
        console.error('❌ Failed for user:', user._id, 'role:', user.role);
        console.error('Error:', userErr.message);
        console.error('Full error:', userErr);
      }
    }

    res.status(201).json({
      success: true,
      message: `Notification sent to ${notifications.length} recipient(s)`,
      count: notifications.length,
    });
  } catch (err) {
    console.error('=== TOP LEVEL CATCH ===', err);
    next(err);
  }
};
