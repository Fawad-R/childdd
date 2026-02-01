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
    time: { type: Date },
    items: [{ type: String }],
    amount: {
      type: String,
      enum: ['all', 'most', 'some', 'little', 'none']
    },
    notes: { type: String }
  }],
  naps: [{
    startTime: { type: Date },
    endTime: { type: Date },
    duration: { type: Number },
    quality: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'poor']
    },
    notes: { type: String }
  }],
  diaperChanges: [{
    time: { type: Date },
    type: {
      type: String,
      enum: ['wet', 'soiled', 'both', 'dry']
    },
    notes: { type: String }
  }],
  activities: [{
    time: { type: Date },
    type: { type: String },
    description: { type: String },
    duration: { type: Number },
    participationLevel: {
      type: String,
      enum: ['active', 'moderate', 'minimal']
    }
  }],
  mood: {
    overall: {
      type: String,
      enum: ['happy', 'content', 'fussy', 'upset', 'energetic', 'tired', 'sad', 'grow', 'excited']
    },
    notes: { type: String },
    title: { type: String },
  },
  milestones: [{
    type: { type: String },
    description: { type: String },
    achievedDate: { type: Date }
  }],
  supplies: {
    diapers: { type: Number },
    wipes: { type: Number },
    formula: { type: Number },
    other: [{ type: String }]
  },
  healthObservations: [{
    type: { type: String },
    description: { type: String },
    time: { type: Date }
  }],
  photos: [{
    url: { type: String },
    caption: { type: String },
    uploadedAt: { type: Date }
  }],
  notes: { type: String },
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