// services/policy.service.js

const Policy = require('../models/Policy');
const { PolicyTenantAssignment, PolicyTenantAcceptance } = require('../models/Policy');

class PolicyService {
  // ─────────────────────────────────────────────────────────────────
  // Called automatically from createTenant controller
  // Assigns all currently active policies to the new tenant
  // ─────────────────────────────────────────────────────────────────
  static async autoAssignPoliciesToTenant(tenantId) {
    const activePolicies = await Policy.find({ is_active: true });

    if (!activePolicies.length) return;

    const assignments = activePolicies.map((policy) => ({
      policy: policy._id,
      tenant: tenantId,
    }));

    await PolicyTenantAssignment.insertMany(assignments, { ordered: false }).catch(() => {});

    const acceptances = activePolicies.map((policy) => ({
      policy: policy._id,
      tenant: tenantId,
      policy_version: policy.version,
      status: 'pending',
    }));

    await PolicyTenantAcceptance.insertMany(acceptances, { ordered: false }).catch(() => {});
  }

  // ─────────────────────────────────────────────────────────────────
  // Called when Super Admin updates a policy (version increment)
  // Resets all existing "accepted" records to "needs_reaccept"
  // ─────────────────────────────────────────────────────────────────
  static async resetAcceptancesOnPolicyUpdate(policyId) {
    await PolicyTenantAcceptance.updateMany(
      { policy: policyId, status: 'accepted' },
      { status: 'needs_reaccept' }
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // Check if an admin has any pending/needs_reaccept policies
  // Used by the auth middleware to gate first login
  // ─────────────────────────────────────────────────────────────────
  static async hasPendingPolicies(tenantId) {
    const count = await PolicyTenantAcceptance.countDocuments({
      tenant: tenantId,
      status: { $in: ['pending', 'needs_reaccept'] },
    });
    return count > 0;
  }

  // ─────────────────────────────────────────────────────────────────
  // Get all policies for a tenant with their acceptance status
  // ─────────────────────────────────────────────────────────────────
  static async getPoliciesForTenant(tenantId) {
    const assignments = await PolicyTenantAssignment.find({ tenant: tenantId })
      .populate('policy');

    const acceptances = await PolicyTenantAcceptance.find({ tenant: tenantId });

    const acceptanceMap = {};
    acceptances.forEach((a) => {
      acceptanceMap[a.policy.toString()] = a;
    });

    return assignments.map(({ policy }) => {
      const acceptance = acceptanceMap[policy._id.toString()];
      return {
        ...policy.toObject(),
        status: acceptance?.status || 'pending',
        acceptedAt: acceptance?.accepted_at || null,
        acceptedBy: acceptance?.accepted_by || null,
      };
    });
  }
}

module.exports = PolicyService;