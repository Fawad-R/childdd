// models/PolicyModels.js
// All three policy-related models in one file.
// Import in other files like:
//   const Policy = require('./PolicyModels');                          // default → Policy
//   const { PolicyTenantAssignment, PolicyTenantAcceptance } = require('./PolicyModels');

const mongoose = require('mongoose');

// ─────────────────────────────────────────────────────────────────────────────
// Policy  (super admin creates and owns these)
// ─────────────────────────────────────────────────────────────────────────────
const PolicySchema = new mongoose.Schema(
  {
    title:       { type: String, required: true, trim: true },
    content:     { type: String, required: true },
    version:     { type: Number, default: 1 },
    is_required: { type: Boolean, default: true },
    is_active:   { type: Boolean, default: true },
    created_by:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

const Policy = mongoose.model('Policy', PolicySchema);

// ─────────────────────────────────────────────────────────────────────────────
// PolicyTenantAssignment  (which policies are assigned to which tenants)
// ─────────────────────────────────────────────────────────────────────────────
const PolicyTenantAssignmentSchema = new mongoose.Schema(
  {
    policy: { type: mongoose.Schema.Types.ObjectId, ref: 'Policy', required: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  },
  { timestamps: true }
);

PolicyTenantAssignmentSchema.index({ policy: 1, tenant: 1 }, { unique: true });

const PolicyTenantAssignment = mongoose.model('PolicyTenantAssignment', PolicyTenantAssignmentSchema);

// ─────────────────────────────────────────────────────────────────────────────
// PolicyTenantAcceptance  (whether each tenant's admin has accepted each policy)
// ─────────────────────────────────────────────────────────────────────────────
const PolicyTenantAcceptanceSchema = new mongoose.Schema(
  {
    policy:         { type: mongoose.Schema.Types.ObjectId, ref: 'Policy', required: true },
    tenant:         { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
    policy_version: { type: Number, required: true },  // snapshot of version at time of acceptance
    status:         {
      type: String,
      enum: ['pending', 'accepted', 'needs_reaccept'],
      default: 'pending',
    },
    accepted_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // which admin accepted
    accepted_at: { type: Date },
  },
  { timestamps: true }
);

PolicyTenantAcceptanceSchema.index({ policy: 1, tenant: 1 }, { unique: true });

const PolicyTenantAcceptance = mongoose.model('PolicyTenantAcceptance', PolicyTenantAcceptanceSchema);

// ─────────────────────────────────────────────────────────────────────────────
// Exports
// Default export → Policy  (so existing `require('./Policy')` still works)
// Named exports  → PolicyTenantAssignment, PolicyTenantAcceptance
// ─────────────────────────────────────────────────────────────────────────────
module.exports = Policy;
module.exports.PolicyTenantAssignment = PolicyTenantAssignment;
module.exports.PolicyTenantAcceptance = PolicyTenantAcceptance;