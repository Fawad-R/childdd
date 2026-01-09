
// ============================================================================
// 10. INCIDENT REPORT MODEL
// ============================================================================
const { default: mongoose } = require("mongoose");

const incidentReportSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  childId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Child',
    required: true
  },
  incidentNumber: {
    type: String,
    required: true,
    unique: true
  },
  date: {
    type: Date,
    required: true
  },
  time: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['injury', 'illness', 'behavioral', 'accident', 'allergy', 'medication', 'other'],
    required: true
  },
  severity: {
    type: String,
    enum: ['minor', 'moderate', 'severe', 'critical'],
    required: true
  },
  location: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  injury: {
    bodyPart: String,
    type: String,
    treatment: String
  },
  witnessedBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  actionTaken: {
    type: String,
    required: true
  },
  medicalAttention: {
    required: Boolean,
    provided: Boolean,
    provider: String,
    details: String
  },
  parentNotification: {
    method: {
      type: String,
      enum: ['phone', 'email', 'in-person', 'app']
    },
    notifiedAt: Date,
    notifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    parentResponse: String
  },
  followUp: {
    required: Boolean,
    completed: Boolean,
    notes: String,
    completedAt: Date
  },
  photos: [{
    url: String,
    caption: String,
    uploadedAt: Date
  }],
  status: {
    type: String,
    enum: ['open', 'under-review', 'resolved', 'closed'],
    default: 'open'
  },
  reportedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  parentSignature: {
    signed: Boolean,
    signedAt: Date,
    signature: String
  }
}, {
  timestamps: true
});

incidentReportSchema.index({ tenantId: 1, childId: 1, date: -1 });
incidentReportSchema.index({ incidentNumber: 1 });
incidentReportSchema.index({ status: 1 });

module.exports = mongoose.model('IncidentReport', incidentReportSchema);
