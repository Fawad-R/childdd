// ============================================================================
// 17. DOCUMENT MODEL (General Document Storage)
// ============================================================================
const { default: mongoose } = require("mongoose");

const documentSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  description: String,
  category: {
    type: String,
    enum: ['policy', 'form', 'handbook', 'report', 'certificate', 'other'],
    required: true
  },
  file: {
    url: { type: String, required: true },
    type: String,
    size: Number,
    originalName: String
  },
  relatedTo: {
    modelType: {
      type: String,
      enum: ['Child', 'User', 'Tenant', 'Classroom', 'Incident', 'None']
    },
    modelId: mongoose.Schema.Types.ObjectId
  },
  accessLevel: {
    type: String,
    enum: ['public', 'staff', 'admin', 'specific-users'],
    default: 'staff'
  },
  allowedUsers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  version: {
    type: Number,
    default: 1
  },
  previousVersions: [{
    version: Number,
    url: String,
    uploadedAt: Date,
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }],
  expiryDate: Date,
  tags: [String],
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

documentSchema.index({ tenantId: 1, category: 1 });
documentSchema.index({ 'relatedTo.modelType': 1, 'relatedTo.modelId': 1 });

module.exports = mongoose.model('Document', documentSchema);
