
// ============================================================================
// NOTIFICATION SERVICE
// ============================================================================

// services/notification.service.js
const { Notification } = require('../models/Notification');
const emailService = require('./email.service');

class NotificationService {
  async sendNotification(notificationData) {
    const {
      recipient,
      type,
      title,
      body,
      priority = 'normal',
      actionUrl,
      relatedModel,
      channels = { inApp: true, email: false, sms: false, push: false },
      tenantId
    } = notificationData;
    
    // Create in-app notification
    const notification = await Notification.create({
      tenantId,
      recipient,
      type,
      title,
      body,
      priority,
      actionUrl,
      relatedModel,
      channels
    });
    
    // Send email notification if enabled
    if (channels.email) {
      const user = await User.findById(recipient);
      if (user && user.preferences.notifications.email) {
        await emailService.sendEmail(
          user.email,
          title,
          `<h1>${title}</h1><p>${body}</p>${actionUrl ? `<a href="${actionUrl}">View Details</a>` : ''}`
        );
        
        notification.sent.email = {
          sent: true,
          sentAt: new Date()
        };
        await notification.save();
      }
    }
    
    // SMS and Push notifications would be implemented here
    // with Twilio for SMS and FCM for Push
    
    return notification;
  }
  
  async markAsRead(notificationId, userId) {
    const notification = await Notification.findOneAndUpdate(
      { _id: notificationId, recipient: userId },
      { read: true, readAt: new Date() },
      { new: true }
    );
    
    return notification;
  }
  
  async markAllAsRead(userId) {
    await Notification.updateMany(
      { recipient: userId, read: false },
      { read: true, readAt: new Date() }
    );
  }
  
  async getUserNotifications(userId, filters = {}) {
    const { unreadOnly, type, page = 1, limit = 20 } = filters;
    
    const query = { recipient: userId };
    if (unreadOnly) query.read = false;
    if (type) query.type = type;
    
    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const count = await Notification.countDocuments(query);
    const unreadCount = await Notification.countDocuments({
      recipient: userId,
      read: false
    });
    
    return {
      notifications,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      total: count,
      unreadCount
    };
  }
  
  async deleteNotification(notificationId, userId) {
    await Notification.findOneAndDelete({
      _id: notificationId,
      recipient: userId
    });
  }
  
  // Specific notification types
  async sendIncidentNotification(incident) {
    const child = await Child.findById(incident.childId);
    
    // Notify all parents
    for (const parent of child.parents) {
      await this.sendNotification({
        tenantId: incident.tenantId,
        recipient: parent.userId,
        type: 'incident',
        title: 'Incident Report',
        body: `An incident has been reported for ${child.fullName}`,
        priority: incident.severity === 'critical' ? 'urgent' : 'high',
        actionUrl: `/incidents/${incident._id}`,
        relatedModel: {
          modelType: 'IncidentReport',
          modelId: incident._id
        },
        channels: { inApp: true, email: true }
      });
    }
  }
  
  async sendPaymentReminder(invoice) {
    await this.sendNotification({
      tenantId: invoice.tenantId,
      recipient: invoice.parentId,
      type: 'payment',
      title: 'Payment Due',
      body: `Invoice ${invoice.invoiceNumber} is due on ${invoice.dueDate.toLocaleDateString()}`,
      priority: 'high',
      actionUrl: `/billing/invoices/${invoice._id}`,
      relatedModel: {
        modelType: 'ParentInvoice',
        modelId: invoice._id
      },
      channels: { inApp: true, email: true }
    });
  }
  
  async sendEventReminder(event) {
    const recipients = [
      ...event.participants.parents,
      ...event.participants.staff
    ];
    
    for (const recipientId of recipients) {
      await this.sendNotification({
        tenantId: event.tenantId,
        recipient: recipientId,
        type: 'event',
        title: 'Event Reminder',
        body: `Reminder: ${event.title} is scheduled for ${event.startDate.toLocaleDateString()}`,
        priority: 'normal',
        actionUrl: `/events/${event._id}`,
        relatedModel: {
          modelType: 'Event',
          modelId: event._id
        },
        channels: { inApp: true, email: true }
      });
    }
  }
}

module.exports = new NotificationService();
