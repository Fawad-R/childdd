// ============================================================================
// 6. CLASSROOM MODEL
// ============================================================================
const { default: mongoose } = require("mongoose");

const classroomSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  ageGroup: {
    min: Number,
    max: Number
  },
  capacity: {
    type: Number,
    required: true
  },
  currentEnrollment: {
    type: Number,
    default: 0
  },
  assignedStaff: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    role: {
      type: String,
      enum: ['lead', 'assistant', 'aide']
    },
    assignedDate: Date
  }],
  schedule: {
    openTime: String,
    closeTime: String,
    daysOpen: [String]
  },
  room: {
    number: String,
    location: String,
    size: Number
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'full'],
    default: 'active'
  },
  description: String,
  activities: [String]
}, {
  timestamps: true
});

classroomSchema.index({ tenantId: 1 });
classroomSchema.index({ status: 1 });

module.exports = mongoose.model('Classroom', classroomSchema);
