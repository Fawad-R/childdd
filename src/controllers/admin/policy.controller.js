// controllers/admin/policy.controller.js
// Tenant-admin facing policy endpoints.
// Superadmin CRUD lives in controllers/superadmin/policy.controller.js

const Policy = require('../../models/Policy');
const { PolicyTenantAssignment, PolicyTenantAcceptance } = require('../../models/Policy');
const PolicyService = require('../../services/policy.service');
const ApiError = require('../../utils/ApiError');

// ─────────────────────────────────────────────────────────────────────────────
// GET /admin/policies
// Returns all policies assigned to this admin's tenant, with acceptance status
// ─────────────────────────────────────────────────────────────────────────────
exports.getAdminPolicies = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const policies = await PolicyService.getPoliciesForTenant(tenantId);
    res.json({ success: true, data: { policies } });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /admin/policies/pending-count
// Used by the login flow to decide whether to gate the admin behind the
// policy acceptance screen. Returns { hasPending: boolean }
// ─────────────────────────────────────────────────────────────────────────────
exports.getPendingPoliciesCount = async (req, res, next) => {
  try {
    console.log('Checking pending policies for tenant:', req.user);
    const tenantId = req.user.tenantId;
    const hasPending = await PolicyService.hasPendingPolicies(tenantId);
    res.json({ success: true, data: { hasPending } });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /admin/policies/:id/accept
// Marks a single policy as accepted for this tenant.
// Upserts so it is safe to call multiple times (e.g. re-acceptance after update)
// ─────────────────────────────────────────────────────────────────────────────
exports.acceptPolicy = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const policyId = req.params.id;

    const policy = await Policy.findById(policyId);
    if (!policy) return next(new ApiError(404, 'Policy not found'));

    // Verify this policy is actually assigned to this tenant
    const assignment = await PolicyTenantAssignment.findOne({
      policy: policyId,
      tenant: tenantId,
    });
    if (!assignment) return next(new ApiError(403, 'This policy is not assigned to your account'));

    await PolicyTenantAcceptance.findOneAndUpdate(
      { policy: policyId, tenant: tenantId },
      {
        status:         'accepted',
        policy_version: policy.version,
        accepted_by:    req.user._id,
        accepted_at:    new Date(),
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, message: 'Policy accepted' });
  } catch (err) {
    next(err);
  }
};