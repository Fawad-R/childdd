// / ============================================================================
// 14. EVENT/CALENDAR MODEL
// ============================================================================
const { default: mongoose } = require("mongoose");

const eventSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  title: {
    type: String,
    required: true
  },
  description: String,
  type: {
    type: String,
    enum: ['holiday', 'field-trip', 'parent-meeting', 'staff-meeting', 'birthday', 'activity', 'closure', 'other'],
    required: true
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: Date,
  allDay: {
    type: Boolean,
    default: false
  },
  location: String,
  classrooms: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Classroom'
  }],
  participants: {
    children: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Child'
    }],
    staff: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }],
    parents: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }]
  },
  visibility: {
    type: String,
    enum: ['public', 'staff-only', 'admin-only', 'specific'],
    default: 'public'
  },
  requiresRSVP: {
    type: Boolean,
    default: false
  },
  rsvps: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    response: {
      type: String,
      enum: ['attending', 'not-attending', 'maybe']
    },
    respondedAt: Date
  }],
  reminders: [{
    time: Date,
    sent: {
      type: Boolean,
      default: false
    }
  }],
  recurring: {
    isRecurring: {
      type: Boolean,
      default: false
    },
    frequency: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'yearly']
    },
    endDate: Date
  },
  attachments: [{
    name: String,
    url: String,
    type: String
  }],
  status: {
    type: String,
    enum: ['scheduled', 'ongoing', 'completed', 'cancelled'],
    default: 'scheduled'
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

eventSchema.index({ tenantId: 1, startDate: 1 });
eventSchema.index({ type: 1, status: 1 });

module.exports = mongoose.model('Event', eventSchema);
