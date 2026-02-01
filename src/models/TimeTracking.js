const mongoose = require('mongoose');

const timeTrackingSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  userId: {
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
    method: {
      type: String,
      enum: ['manual', 'qr', 'nfc', 'biometric', 'app']
    },
    location: String
  },
  clockOut: {
    time: Date,
    method: {
      type: String,
      enum: ['manual', 'qr', 'nfc', 'biometric', 'app']
    },
    location: String
  },
   attendanceStatus: {
    type: String,
    enum: ['present', 'absent', 'late', 'on-leave', 'half-day'],
    default: 'present'
  },
  // markedByAdmin
  totalHours: Number,     // in hours, calculated automatically
  overtime: Number,       // in hours
  notes: String
}, {
  timestamps: true
});

timeTrackingSchema.index({ tenantId: 1, userId: 1, date: -1 });

module.exports = mongoose.model('TimeTracking', timeTrackingSchema);
