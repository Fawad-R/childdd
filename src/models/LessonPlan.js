const mongoose = require('mongoose');

const lessonPlanSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  title: { type: String, required: true },
  week: { type: String }, // e.g., Week 1, Week 2
  description: { type: String },
  startDate: Date,
  endDate: Date,
  classrooms: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Classroom' }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: {
    type: String,
    enum: ['draft', 'published', 'archived'],
    default: 'draft'
  }
}, {
  timestamps: true
});

lessonPlanSchema.index({ tenantId: 1, week: 1 });

module.exports = mongoose.model('LessonPlan', lessonPlanSchema);
