// models/ErrorLog.js
const mongoose = require('mongoose');

const errorLogSchema = new mongoose.Schema({
  tenantId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Tenant' 
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  message: { 
    type: String, 
    required: true 
  },
  stack: String, // Error stack trace
  endpoint: String, // API endpoint where error occurred
  method: String, // HTTP method (GET, POST, etc.)
  statusCode: Number,
  requestBody: mongoose.Schema.Types.Mixed,
  severity: { 
    type: String, 
    enum: ['Low', 'Medium', 'High', 'Critical'], 
    default: 'Medium' 
  },
  resolved: {
    type: Boolean,
    default: false
  },
  resolvedAt: Date,
  resolvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, { 
  timestamps: true 
});

errorLogSchema.index({ tenantId: 1, createdAt: -1 });
errorLogSchema.index({ severity: 1, resolved: 1 });
errorLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('ErrorLog', errorLogSchema);