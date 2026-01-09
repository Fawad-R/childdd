// ============================================================================
// 19. AUDIT LOG MODEL (System-wide activity tracking)
// ============================================================================
const { default: mongoose } = require("mongoose");

const auditLogSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant'
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  action: {
    type: String,
    required: true,
    enum: [
      'create', 'read', 'update', 'delete', 
      'login', 'logout', 'approve', 'reject',
      'export', 'import', 'share'
    ]
  },
  entity: {
    type: String,
    required: true
  },
  entityId: mongoose.Schema.Types.ObjectId,
  changes: {
    before: mongoose.Schema.Types.Mixed,
    after: mongoose.Schema.Types.Mixed
  },
  ipAddress: String,
  userAgent: String,
  description: String,
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'low'
  }
}, {
  timestamps: true
});

auditLogSchema.index({ tenantId: 1, createdAt: -1 });
auditLogSchema.index({ user: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, entity: 1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
