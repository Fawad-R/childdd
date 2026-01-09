// ============================================================================
// 7. ATTENDANCE MODEL
// ============================================================================
const { default: mongoose } = require("mongoose");

const attendanceSchema = new mongoose.Schema({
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
  date: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['present', 'absent', 'late', 'excused', 'sick', 'vacation'],
    required: true
  },
  checkIn: {
    time: Date,
    method: {
      type: String,
      enum: ['manual', 'qr', 'biometric', 'app']
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    droppedBy: String,
    notes: String,
    temperature: Number,
    healthCheck: {
      passed: Boolean,
      notes: String
    }
  },
  checkOut: {
    time: Date,
    method: {
      type: String,
      enum: ['manual', 'qr', 'biometric', 'app']
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    pickedUpBy: String,
    authorizedPickup: Boolean,
    notes: String
  },
  notes: String
}, {
  timestamps: true
});

attendanceSchema.index({ tenantId: 1, childId: 1, date: -1 });
attendanceSchema.index({ date: -1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
