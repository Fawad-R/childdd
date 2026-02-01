const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  type: {
    type: String,
    enum: ['meeting','tour','consultation', 'parent-meeting', 'staff-meeting', 'other'],
    required: true
  },
  childId: { type: mongoose.Schema.Types.ObjectId, ref: 'Child' },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  preferredDate: { type: Date, required: true },
  preferredTime: String,
  message: String,
  status: {
    type: String,
    enum: ['pending', 'approved', 'declined', 'completed'],
    default: 'pending'
  },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  responseMessage: String
}, {
  timestamps: true
});

appointmentSchema.index({ tenantId: 1, preferredDate: 1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
