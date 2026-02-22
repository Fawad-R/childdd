// controllers/superadmin/notification.controller.js
const Notification = require('../../models/Notification');
const ApiError = require('../../utils/ApiError');

// ==============================
// CREATE NOTIFICATION
// ==============================
exports.createNotification = async (req, res, next) => {
  try {
    const {
      tenantId,
      recipient,
      type,
      title,
      body,
      priority,
      actionUrl,
      relatedModel,
      channels,
      expiresAt
    } = req.body;

    if (!recipient) return next(new ApiError(400, 'Recipient is required'));
    if (!type) return next(new ApiError(400, 'Notification type is required'));
    if (!title) return next(new ApiError(400, 'Notification title is required'));

    const notification = await Notification.create({
      tenantId,
      recipient,
      type,
      title,
      body,
      priority,
      actionUrl,
      relatedModel,
      channels,
      expiresAt
    });

    res.status(201).json({
      success: true,
      message: 'Notification created successfully',
      data: notification
    });

  } catch (err) {
    next(err);
  }
};

// ==============================
// GET NOTIFICATIONS
// ==============================
exports.getNotifications = async (req, res, next) => {
  try {
    const { recipient, tenantId, read, type, page = 1, limit  } = req.query;

    const query = {};
    if (recipient) query.recipient = recipient;
    if (tenantId) query.tenantId = tenantId;
    if (read !== undefined) query.read = read === 'true';
    if (type) query.type = type;

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit);

    const total = await Notification.countDocuments(query);

    res.json({
      success: true,
      data: {
        notifications,
        pagination: {
          total,
          totalPages: Math.ceil(total / limit),
          currentPage: Number(page)
        }
      }
    });
  } catch (err) {
    next(err);
  }
};

// ==============================
// GET SINGLE NOTIFICATION
// ==============================
exports.getNotificationById = async (req, res, next) => {
  try {
    const notification = await Notification.findById(req.params.id);

    if (!notification) return next(new ApiError(404, 'Notification not found'));

    res.json({ success: true, data: notification });
  } catch (err) {
    next(err);
  }
};

// ==============================
// MARK NOTIFICATION AS READ
// ==============================
exports.markAsRead = async (req, res, next) => {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) return next(new ApiError(404, 'Notification not found'));

    notification.read = true;
    notification.readAt = new Date();
    await notification.save();

    res.json({
      success: true,
      message: 'Notification marked as read',
      data: notification
    });
  } catch (err) {
    next(err);
  }
};

// ==============================
// DELETE NOTIFICATION
// ==============================
exports.deleteNotification = async (req, res, next) => {
  try {
    const deleted = await Notification.findByIdAndDelete(req.params.id);
    if (!deleted) return next(new ApiError(404, 'Notification not found'));

    res.json({
      success: true,
      message: 'Notification deleted'
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/superadmin/notifications/send
exports.sendNotification = async (req, res, next) => {
  try {
    const { recipientIds, tenantId, role, title, message, category, type, actionUrl } = req.body;
    // recipientIds: specific users OR derive from role+tenantId
    let targets = recipientIds;

    if (!targets?.length && role) {
      // find all users with that role under tenantId
      const User = require('../../models/User');
      const users = await User.find({ role, ...(tenantId && { tenantId }) }).select('_id');
      targets = users.map(u => u._id);
    }

    const notifications = await Notification.insertMany(
      targets.map(recipient => ({
        recipient, tenantId, title, message,
        category: category || 'announcement',
        type: type || 'info',
        actionUrl, isRead: false,
      }))
    );

    res.status(201).json({ success: true, count: notifications.length });
  } catch (err) { next(err); }
};