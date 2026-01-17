// ============================================================================
// 20. REPORT MODEL (Generated Reports)
// ============================================================================
const { default: mongoose } = require("mongoose");

const reportSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },

    // ✅ NEW FIELD
  childId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Child",
    required: true,
    // index: true
  },

    // ✅ CLASSROOM
  classId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Classroom",
    required: true,
    index: true
  },

  name: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: [
      'attendance', 'financial', 'enrollment', 'staff-performance',
      'incident', 'compliance', 'activity', 'custom'
    ],
    required: true
  },
  dateRange: {
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true }
  },
  filters: mongoose.Schema.Types.Mixed,
  data: mongoose.Schema.Types.Mixed,
  fileUrl: String,
  format: {
    type: String,
    enum: ['pdf', 'excel', 'csv', 'json'],
    default: 'pdf'
  },
  status: {
    type: String,
    enum: ['generating', 'completed', 'failed'],
    default: 'generating'
  },
  generatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  expiresAt: Date
}, {
  timestamps: true
});

reportSchema.index({ tenantId: 1, type: 1, createdAt: -1 });
reportSchema.index({ generatedBy: 1 });

module.exports = mongoose.model('Report', reportSchema);
