// models/Notification.js
const mongoose = require('mongoose');

const tenantNotificationSchema = new mongoose.Schema({
  // Who should see this notification
  recipientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  recipientRole: {
    type: String,
    // enum: ['superadmin', 'admin', 'staff', 'parent'],
    required: true
  },
  
  // Notification content
  title: {
    type: String,
    required: true
  },
  message: {
    type: String,
    required: true
  },
  
  // Categorization - This tells you the PURPOSE
  category: {
    type: String,
    required: true,
    enum: [
      'tenant_onboarding',      // New tenant registered
      'payment',                // Payment success/failure
      'subscription',           // Subscription changes
      'security',               // Security alerts
      'system',                 // System updates/maintenance
      'user_activity',          // New user, role changes
      'compliance',             // Compliance issues
      'support',                // Support ticket updates
      'error',                  // System errors
      'announcement'  ,          // General announcements
      'appointment'
    ]
  },
  
  // Type (visual appearance)
  type: {
    type: String,
    enum: ['success', 'error', 'warning', 'info'],
    default: 'info'
  },
  priority: {
  type: String,
  enum: ['low', 'normal', 'high', 'urgent'],
  default: 'normal'
},
  // Related data - helps track what the notification is about
  relatedEntity: {
    entityType: {
      type: String,
      enum: ['Tenant', 'User', 'Appointment', 'Payment', 'SupportTicket', 'ErrorLog', 'Onboarding', 'Invoice', 'Child', 'Staff']
    },
    entityId: mongoose.Schema.Types.ObjectId
  },
  
  // Action link (optional - where to go when clicked)
  actionUrl: String,
  actionText: String, // e.g., "View Details", "Fix Issue"
  
  // Status
  isRead: {
    type: Boolean,
    default: false
  },
  readAt: Date,
  
  // Metadata
  metadata: mongoose.Schema.Types.Mixed, // Extra data like payment amount, tenant name, etc.
  
  // Auto-dismiss
  expiresAt: Date // Auto-delete after this date
}, {
  timestamps: true
});

// Indexes
tenantNotificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
tenantNotificationSchema.index({ recipientRole: 1, isRead: 1, createdAt: -1 });
tenantNotificationSchema.index({ category: 1, createdAt: -1 });
tenantNotificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // Auto-delete expired

module.exports = mongoose.model('TenantNotification', tenantNotificationSchema);