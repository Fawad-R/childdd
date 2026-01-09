// ============================================================================
// 9. ACTIVITY LOG MODEL
// ============================================================================
const { default: mongoose } = require("mongoose");

const activityLogSchema = new mongoose.Schema({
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
    required: true,
    default: Date.now
  },
  meals: [{
    type: {
      type: String,
      enum: ['breakfast', 'lunch', 'snack', 'dinner']
    },
    time: Date,
    items: [String],
    amount: {
      type: String,
      enum: ['all', 'most', 'some', 'little', 'none']
    },
    notes: String
  }],
  naps: [{
    startTime: Date,
    endTime: Date,
    duration: Number,
    quality: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'poor']
    },
    notes: String
  }],
  diaperChanges: [{
    time: Date,
    type: {
      type: String,
      enum: ['wet', 'soiled', 'both', 'dry']
    },
    notes: String
  }],
  activities: [{
    time: Date,
    type: String,
    description: String,
    duration: Number,
    participationLevel: {
      type: String,
      enum: ['active', 'moderate', 'minimal']
    }
  }],
  mood: {
    overall: {
      type: String,
      enum: ['happy', 'content', 'fussy', 'upset', 'energetic', 'tired']
    },
    notes: String
  },
  milestones: [{
    type: String,
    description: String,
    achievedDate: Date
  }],
  supplies: {
    diapers: Number,
    wipes: Number,
    formula: Number,
    other: [String]
  },
  healthObservations: [{
    type: String,
    description: String,
    time: Date
  }],
  photos: [{
    url: String,
    caption: String,
    uploadedAt: Date
  }],
  notes: String,
  recordedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

activityLogSchema.index({ tenantId: 1, childId: 1, date: -1 });
activityLogSchema.index({ childId: 1, date: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
