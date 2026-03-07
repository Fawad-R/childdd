// services/notification.service.js
const Notification = require('../models/TenantNotification');

class TenantNotificationService {
  
  /**
   * Send notification to specific user
   */
static async sendToUser(recipientId, recipientRole, data) {
  // Normalize role to a known value if needed
  const allowedRoles = ['superadmin', 'admin', 'staff', 'parent', 'teacher', 'owner'];
  const safeRole = allowedRoles.includes(recipientRole) ? recipientRole : 'staff';

  const notification = await Notification.create({
    recipientId,
    recipientRole: safeRole,   // ✅ never passes an invalid role
    title: data.title,
    message: data.message,
    category: data.category,
    type: data.type || 'info',
    priority: data.priority || 'normal', 
    relatedEntity: data.relatedEntity,
    actionUrl: data.actionUrl,
    actionText: data.actionText,
    metadata: data.metadata,
    expiresAt: data.expiresAt
  });

  return notification;
}
  
  /**
   * Send notification to all super admins
   */
  static async sendToAllSuperAdmins(data) {
    const User = require('../models/User');
    const superAdmins = await User.find({ role: 'superadmin' }).select('_id');
    
    const notifications = await Promise.all(
      superAdmins.map(admin => 
        this.sendToUser(admin._id, 'superadmin', data)
      )
    );
    
    return notifications;
  }
  
  /**
   * Send notification to all admins of a tenant
   */
  static async sendToTenantAdmins(tenantId, data) {
    const User = require('../models/User');
    const admins = await User.find({ 
      tenantId, 
      role: { $in: ['admin', 'owner'] } 
    }).select('_id role');
    
    const notifications = await Promise.all(
      admins.map(admin => 
        this.sendToUser(admin._id, admin.role, data)
      )
    );
    
    return notifications;
  }
  
  /**
   * Pre-built notification templates
   */
  
  // New tenant onboarded
  static async notifyTenantOnboarded(tenantId, tenantName) {
    return this.sendToAllSuperAdmins({
      title: 'New Tenant Onboarded',
      message: `${tenantName} has successfully completed onboarding`,
      category: 'tenant_onboarding',
      type: 'success',
      relatedEntity: {
        entityType: 'Tenant',
        entityId: tenantId
      },
      actionUrl: `/super-admin/tenants/${tenantId}`,
      actionText: 'View Tenant'
    });
  }
  
  // Payment failed
  static async notifyPaymentFailed(tenantId, tenantName, amount, invoiceId) {
    return this.sendToAllSuperAdmins({
      title: 'Payment Failed',
      message: `Payment of $${amount} failed for ${tenantName}`,
      category: 'payment',
      type: 'error',
      relatedEntity: {
        entityType: 'Invoice',
        entityId: invoiceId
      },
      metadata: { amount, tenantName },
      actionUrl: `/super-admin/tenants/${tenantId}/billing`,
      actionText: 'View Details'
    });
  }
  
  // Low server resources
  static async notifyLowResources(cpuUsage, memoryUsage) {
    return this.sendToAllSuperAdmins({
      title: 'Server Resources Low',
      message: `CPU: ${cpuUsage}%, Memory: ${memoryUsage}%`,
      category: 'system',
      type: 'warning',
      metadata: { cpuUsage, memoryUsage },
      actionUrl: '/super-admin/system-health',
      actionText: 'Check System Health'
    });
  }
  
  // System update available
  static async notifySystemUpdate(version) {
    return this.sendToAllSuperAdmins({
      title: 'System Update Available',
      message: `Version ${version} is now available`,
      category: 'system',
      type: 'info',
      metadata: { version },
      actionUrl: '/super-admin/settings',
      actionText: 'Update Now'
    });
  }
  
  // New user registered
  static async notifyNewUser(userId, userName, tenantName) {
    return this.sendToAllSuperAdmins({
      title: 'New User Registered',
      message: `${userName} registered in ${tenantName}`,
      category: 'user_activity',
      type: 'success',
      relatedEntity: {
        entityType: 'User',
        entityId: userId
      },
      actionUrl: `/super-admin/users/${userId}`,
      actionText: 'View User'
    });
  }
  
  // Security alert
  static async notifySecurityAlert(userId, reason, ipAddress) {
    return this.sendToAllSuperAdmins({
      title: 'Security Alert',
      message: `${reason} from IP ${ipAddress}`,
      category: 'security',
      type: 'error',
      relatedEntity: {
        entityType: 'User',
        entityId: userId
      },
      metadata: { reason, ipAddress },
      actionUrl: '/super-admin/security',
      actionText: 'Investigate'
    });
  }
  
  // Compliance issue
  static async notifyComplianceIssue(tenantId, tenantName, issue) {
    return this.sendToAllSuperAdmins({
      title: 'Compliance Issue',
      message: `${tenantName}: ${issue}`,
      category: 'compliance',
      type: 'warning',
      relatedEntity: {
        entityType: 'Tenant',
        entityId: tenantId
      },
      actionUrl: `/super-admin/compliance`,
      actionText: 'Review Compliance'
    });
  }
  
  // Support ticket created
  static async notifySupportTicket(ticketId, tenantName, issue) {
    return this.sendToAllSuperAdmins({
      title: 'New Support Ticket',
      message: `${tenantName}: ${issue}`,
      category: 'support',
      type: 'info',
      relatedEntity: {
        entityType: 'SupportTicket',
        entityId: ticketId
      },
      actionUrl: `/super-admin/support/tickets/${ticketId}`,
      actionText: 'View Ticket'
    });
  }
  
  // Critical error
  static async notifyCriticalError(errorMessage, endpoint) {
    return this.sendToAllSuperAdmins({
      title: 'Critical System Error',
      message: `Error at ${endpoint}: ${errorMessage}`,
      category: 'error',
      type: 'error',
      metadata: { errorMessage, endpoint },
      actionUrl: '/super-admin/support/error-logs',
      actionText: 'View Error Logs'
    });
  }
  
  /**
   * Get user notifications
   */
  static async getUserNotifications(userId, options = {}) {
    const { 
      isRead, 
      category, 
      page = 1, 
      limit = 20 
    } = options;
    
    const query = { recipientId: userId };
    if (isRead !== undefined) query.isRead = isRead;
    if (category) query.category = category;
    
    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit);
    
    const total = await Notification.countDocuments(query);
    const unreadCount = await Notification.countDocuments({ 
      recipientId: userId, 
      isRead: false 
    });
    
    return {
      notifications,
      total,
      unreadCount,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / limit)
      }
    };
  }
  
  /**
   * Mark notification as read
   */
  static async markAsRead(notificationId, userId) {
    const notification = await Notification.findOneAndUpdate(
      { _id: notificationId, recipientId: userId },
      { isRead: true, readAt: new Date() },
      { new: true }
    );
    
    return notification;
  }
  
  /**
   * Mark all as read
   */
  static async markAllAsRead(userId) {
    await Notification.updateMany(
      { recipientId: userId, isRead: false },
      { isRead: true, readAt: new Date() }
    );
  }
  
  /**
   * Delete notification
   */
  static async deleteNotification(notificationId, userId) {
    await Notification.findOneAndDelete({ 
      _id: notificationId, 
      recipientId: userId 
    });
  }
  
  /**
   * Clear all notifications
   */
  static async clearAll(userId) {
    await Notification.deleteMany({ recipientId: userId });
  }
}

module.exports = TenantNotificationService;