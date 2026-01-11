// models/SupportTicket.js
const mongoose = require('mongoose');

const supportTicketSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // could be admin/parent/staff
  issue: { type: String, required: true },
  description: String,
  priority: { type: String, enum: ['Low','Medium','High'], default: 'Medium' },
  status: { type: String, enum: ['Open','In Progress','Resolved','Closed'], default: 'Open' },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // staff/support assigned
  responseTimeHours: Number, // can calculate avg response
  createdAt: { type: Date, default: Date.now },
  resolvedAt: Date
}, { timestamps: true });

supportTicketSchema.index({ tenantId: 1, status: 1, priority: 1 });
supportTicketSchema.index({ createdAt: -1 });

module.exports = mongoose.model('SupportTicket', supportTicketSchema);

