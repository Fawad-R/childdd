// models/Feature.model.js
const mongoose = require('mongoose');

const featureSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  key: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  description: {
    type: String,
    required: true
  },
  enabled: {
    type: Boolean,
    default: false
  },
  scope: {
    type: String,
    // enum: ['global', 'per_tenant'],
    default: 'per_tenant',
    required: true
  },
  category: {
    type: String,
    // enum: ['analytics', 'communication', 'integration', 'customization', 'ai', 'other'],
    default: 'other'
  },
  
  // For per-tenant features, which plans include this feature
  availableInPlans: [{
    type: String,
    // enum: ['free', 'basic', 'pro', 'enterprise']
  }],
  
  // Limits or configuration for this feature
  config: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: {}
  },
  
  // Feature dependencies (other features required for this to work)
  dependencies: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Feature'
  }],
  
  // Beta or stable
  status: {
    type: String,
    // enum: ['beta', 'stable', 'deprecated'],
    default: 'stable'
  },
  
  // Order for display
  displayOrder: {
    type: Number,
    default: 0
  },
  
  icon: String,
  
  // Metadata
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Indexes
featureSchema.index({ key: 1 });
featureSchema.index({ scope: 1 });
featureSchema.index({ enabled: 1 });
featureSchema.index({ displayOrder: 1 });

module.exports = mongoose.model('Feature', featureSchema);