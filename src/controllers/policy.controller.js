// controllers/superadmin/policy.controller.js

const Policy = require('../models/Policy');
const { PolicyTenantAssignment, PolicyTenantAcceptance } = require('../models/Policy');
const PolicyService = require('../services/policy.service');
const Tenant = require('../models/Tenant');
const ApiError = require('../utils/ApiError');

// ─────────────────────────────────────────────────────────────────────────────
// SUPER ADMIN — POLICY CRUD
// ─────────────────────────────────────────────────────────────────────────────

// GET /super-admin/policies
exports.getAllPolicies = async (req, res, next) => {
  try {
    const policies = await Policy.find().sort({ createdAt: -1 });

    const withCounts = await Promise.all(
      policies.map(async (policy) => {
        const assignedCount = await PolicyTenantAssignment.countDocuments({ policy: policy._id });
        const assignedTenants = await PolicyTenantAssignment.find({ policy: policy._id }).select('tenant');
        return {
          ...policy.toObject(),
          assignedCount,
          assignedTenantIds: assignedTenants.map((a) => a.tenant.toString()),
        };
      })
    );

    res.json({ success: true, data: { policies: withCounts } });
  } catch (err) {
    next(err);
  }
};

// POST /super-admin/policies
exports.createPolicy = async (req, res, next) => {
  try {
    const { title, content, is_required } = req.body;
    if (!title || !content) return next(new ApiError(400, 'Title and content are required'));

    const policy = await Policy.create({
      title,
      content,
      is_required: is_required ?? true,
      created_by: req.user._id,
    });

    res.status(201).json({ success: true, data: { policy } });
  } catch (err) {
    next(err);
  }
};

// PUT /super-admin/policies/:id
// Auto-increments version and resets acceptances to needs_reaccept
exports.updatePolicy = async (req, res, next) => {
  try {
    const { title, content, is_required } = req.body;

    const policy = await Policy.findById(req.params.id);
    if (!policy) return next(new ApiError(404, 'Policy not found'));

    policy.title      = title      ?? policy.title;
    policy.content    = content    ?? policy.content;
    policy.is_required = is_required ?? policy.is_required;
    policy.version   += 1;

    await policy.save();

    await PolicyService.resetAcceptancesOnPolicyUpdate(policy._id);

    res.json({
      success: true,
      message: 'Policy updated. Version incremented. Assigned admins notified.',
      data: { policy },
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /super-admin/policies/:id
exports.deletePolicy = async (req, res, next) => {
  try {
    const policy = await Policy.findByIdAndDelete(req.params.id);
    if (!policy) return next(new ApiError(404, 'Policy not found'));

    await PolicyTenantAssignment.deleteMany({ policy: req.params.id });
    await PolicyTenantAcceptance.deleteMany({ policy: req.params.id });

    res.json({ success: true, message: 'Policy deleted' });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// SUPER ADMIN — ASSIGNMENT
// ─────────────────────────────────────────────────────────────────────────────

// POST /super-admin/policies/:id/assign
exports.assignPolicyToTenants = async (req, res, next) => {
  try {
    const { tenantIds } = req.body;
    const policyId = req.params.id;

    const policy = await Policy.findById(policyId);
    if (!policy) return next(new ApiError(404, 'Policy not found'));

    const existing = await PolicyTenantAssignment.find({ policy: policyId });
    const existingTenantIds = existing.map((a) => a.tenant.toString());

    const removed = existingTenantIds.filter((id) => !tenantIds.includes(id));
    const added   = tenantIds.filter((id) => !existingTenantIds.includes(id));

    if (removed.length) {
      await PolicyTenantAssignment.deleteMany({ policy: policyId, tenant: { $in: removed } });
      await PolicyTenantAcceptance.deleteMany({ policy: policyId, tenant: { $in: removed } });
    }

    if (added.length) {
      const newAssignments = added.map((tenantId) => ({ policy: policyId, tenant: tenantId }));
      const newAcceptances = added.map((tenantId) => ({
        policy: policyId,
        tenant: tenantId,
        policy_version: policy.version,
        status: 'pending',
      }));

      await PolicyTenantAssignment.insertMany(newAssignments, { ordered: false }).catch(() => {});
      await PolicyTenantAcceptance.insertMany(newAcceptances, { ordered: false }).catch(() => {});
    }

    res.json({ success: true, message: 'Policy assignments updated' });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// SUPER ADMIN — ACCEPTANCE STATUS VIEWS
// ─────────────────────────────────────────────────────────────────────────────

// GET /super-admin/policies/acceptance-status
exports.getAllTenantsAcceptanceStatus = async (req, res, next) => {
  try {
    const tenants  = await Tenant.find().select('name contact');
    const policies = await Policy.find().select('_id title version');

    const acceptances = await PolicyTenantAcceptance.find();
    const acceptanceMap = {};
    acceptances.forEach((a) => {
      acceptanceMap[`${a.tenant}_${a.policy}`] = a;
    });

    const result = tenants.map((tenant) => ({
      id:    tenant._id,
      name:  tenant.name,
      email: tenant.contact?.email || '',
      policies: policies.map((policy) => {
        const record = acceptanceMap[`${tenant._id}_${policy._id}`];
        return {
          policyId:   policy._id,
          status:     record?.status || 'not_assigned',
          acceptedAt: record?.accepted_at || null,
        };
      }),
    }));

    res.json({ success: true, data: { tenants: result } });
  } catch (err) {
    next(err);
  }
};

// GET /super-admin/policies/:id/acceptance-status
exports.getPolicyAcceptanceStatus = async (req, res, next) => {
  try {
    const assignments = await PolicyTenantAssignment.find({ policy: req.params.id })
      .populate('tenant', 'name contact');

    const acceptances = await PolicyTenantAcceptance.find({ policy: req.params.id })
      .populate('accepted_by', 'profile.firstName profile.lastName email');

    const acceptanceMap = {};
    acceptances.forEach((a) => {
      acceptanceMap[a.tenant.toString()] = a;
    });

    const tenants = assignments.map(({ tenant }) => {
      const record = acceptanceMap[tenant._id.toString()];
      return {
        id:         tenant._id,
        name:       tenant.name,
        email:      tenant.contact?.email || '',
        status:     record?.status || 'pending',
        acceptedAt: record?.accepted_at || null,
        acceptedBy: record?.accepted_by
          ? `${record.accepted_by.profile?.firstName} ${record.accepted_by.profile?.lastName}`
          : null,
      };
    });

    res.json({ success: true, data: { tenants } });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN — VIEW & ACCEPT POLICIES
// ─────────────────────────────────────────────────────────────────────────────

// GET /admin/policies
exports.getAdminPolicies = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const policies = await PolicyService.getPoliciesForTenant(tenantId);
    res.json({ success: true, data: { policies } });
  } catch (err) {
    next(err);
  }
};

// POST /admin/policies/:id/accept
exports.acceptPolicy = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const policyId = req.params.id;

    const policy = await Policy.findById(policyId);
    if (!policy) return next(new ApiError(404, 'Policy not found'));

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

// GET /admin/policies/pending-count
exports.getPendingPoliciesCount = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const hasPending = await PolicyService.hasPendingPolicies(tenantId);
    res.json({ success: true, data: { hasPending } });
  } catch (err) {
    next(err);
  }
};