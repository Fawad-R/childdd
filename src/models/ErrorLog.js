// models/ErrorLog.js
const mongoose = require('mongoose')
const errorLogSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  message: { type: String, required: true },
  severity: { type: String, enum: ['Low','Medium','High'], default: 'Low' },
  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });

errorLogSchema.index({ tenantId: 1, severity: 1, createdAt: -1 });

module.exports = mongoose.model('ErrorLog', errorLogSchema);
