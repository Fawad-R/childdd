const Notification = require('../models/TenantNotification');
const ApiError = require('../utils/ApiError');
const mongoose = require('mongoose')

/**
 * GET /notifications/me
 * Get notifications for logged-in user only (role + tenant scoped)
 */
exports.getMyNotifications = async (req, res, next) => {
  try {
    const { isRead, category, page = 1, limit = 20 } = req.query;

    // DEBUG: log what we're querying with
    console.log('Auth user:', JSON.stringify(req.user));

    const query = {
      recipientId: new mongoose.Types.ObjectId(req.user._id), // fix #1
      recipientRole: req.user.role
    };

    if (req.user.tenantId) {
      query.tenantId = new mongoose.Types.ObjectId(req.user.tenantId);
    }

    if (isRead !== undefined) query.isRead = isRead === 'true'; // fix #4
    if (category) query.category = category;

    // DEBUG: log the raw query and a sample of all docs
    console.log('Query:', JSON.stringify(query));
    const sampleDocs = await Notification.find({ recipientRole: req.user.role }).limit(3);
    console.log('Sample docs with this role:', JSON.stringify(sampleDocs));

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit)); // also fix page calc using Number(page)
    
    const total = await Notification.countDocuments(query);
    const unreadCount = await Notification.countDocuments({
      ...query,
      isRead: false
    });

    res.json({
      success: true,
      data: notifications,
      unreadCount,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /notifications/me/stats
 */
exports.getMyNotificationStats = async (req, res, next) => {
  try {
    const baseQuery = {
      recipientId: req.user._id,
      recipientRole: req.user.role
    };

    if (req.user.tenantId) {
      baseQuery.tenantId = req.user.tenantId;
    }

    const [total, unread, recent24h] = await Promise.all([
      Notification.countDocuments(baseQuery),
      Notification.countDocuments({ ...baseQuery, isRead: false }),
      Notification.countDocuments({
        ...baseQuery,
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      })
    ]);

    res.json({
      success: true,
      data: { total, unread, recent24h }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /notifications/:id/read
 */
exports.markAsRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        recipientId: req.user._id,
        recipientRole: req.user.role
      },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) {
      return next(new ApiError(404, 'Notification not found'));
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /notifications/read-all
 */
exports.markAllAsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      {
        recipientId: req.user._id,
        recipientRole: req.user.role,
        isRead: false
      },
      { isRead: true, readAt: new Date() }
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /notifications/:id
 */
exports.deleteNotification = async (req, res, next) => {
  try {
    await Notification.findOneAndDelete({
      _id: req.params.id,
      recipientId: req.user._id,
      recipientRole: req.user.role
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};