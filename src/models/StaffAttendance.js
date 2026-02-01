// / ============================================================================
// 8. STAFF ATTENDANCE/TIME TRACKING MODEL

const { default: mongoose } = require("mongoose");

// ============================================================================
const staffAttendanceSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  staffId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  date: {
    type: Date,
    required: true
  },
  clockIn: {
    time: Date,
    location: {
      type: { type: String, default: 'Point' },
      coordinates: [Number]
    },
    method: {
      type: String,
      enum: ['manual', 'biometric', 'app', 'web']
    }
  },
  clockOut: {
    time: Date,
    location: {
      type: { type: String, default: 'Point' },
      coordinates: [Number]
    },
    method: {
      type: String,
      enum: ['manual', 'biometric', 'app', 'web']
    }
  },
  breaks: [{
    start: Date,
    end: Date,
    duration: Number
  }],
  totalHours: Number,
  status: {
    type: String,
    enum: ['present', 'absent', 'late', 'on-leave', 'half-day'],
    default: 'present'
  },
  overtimeHours: Number,
  notes: String,
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

staffAttendanceSchema.index({ tenantId: 1, staffId: 1, date: -1 });

module.exports = mongoose.model('StaffAttendance', staffAttendanceSchema);
