// controllers/superadmin/tenant.controller.js

const Tenant = require('../../models/Tenant');
const OnboardingService = require('../../services/onboarding.service');
const TenantNotificationService = require('../../services/tenant.notification.service');
const ApiError = require('../../utils/ApiError');

// ===============================
// GET ALL TENANTS
// ===============================
exports.getAllTenants = async (req, res, next) => {
  try {
    const { status, approvalStatus, page = 1, limit = 10, search } = req.query;

    const query = {};
    if (status) query.status = status;
    if (approvalStatus) query.approvalStatus = approvalStatus;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { subdomain: { $regex: search, $options: 'i' } },
        { 'contact.email': { $regex: search, $options: 'i' } }
      ];
    }

    const tenants = await Tenant.find(query)
      .populate('owner', 'profile.firstName profile.lastName email')
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .sort({ createdAt: -1 });

    const count = await Tenant.countDocuments(query);

    res.json({
      success: true,
      data: {
        tenants,
        totalPages: Math.ceil(count / limit),
        currentPage: Number(page),
        total: count
      }
    });
  } catch (err) {
    next(err);
  }
};

// ===============================
// GET TENANT BY ID
// ===============================
exports.getTenantById = async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.id)
      .populate('owner')
      .populate('approvedBy');

    if (!tenant) return next(new ApiError(404, 'Tenant not found'));

    res.json({
      success: true,
      data: tenant
    });
  } catch (err) {
    next(err);
  }
};

// ===============================
// CREATE TENANT
// ===============================
exports.createTenant = async (req, res, next) => {
  try {
    const { name, subdomain, location, contact, plan, capacity, owner } = req.body;

    if (!name || !subdomain || !contact?.email || !contact?.phone) {
      return next(new ApiError(400, 'Missing required tenant fields'));
    }

    const existing = await Tenant.findOne({ subdomain });
    if (existing) return next(new ApiError(400, 'Subdomain already exists'));

    const tenant = await Tenant.create({
      name,
      subdomain,
      location,
      contact,
      plan,
      capacity,
      owner,
      status: 'inactive', // becomes active after approval
      approvalStatus: 'pending'
    });
     
    // 🎯 AUTO-INITIALIZE ONBOARDING
    await OnboardingService.initializeOnboarding(tenant._id);
    await TenantNotificationService.notifyTenantOnboarded(
      tenant._id,
      tenant.name
    );
    
    res.status(201).json({
      success: true,
      message: 'Tenant created successfully',
      data: tenant
    });
  } catch (err) {
    next(err);
  }
};

// ===============================
// UPDATE TENANT INFO
// ===============================
exports.updateTenant = async (req, res, next) => {
  try {
    const updates = req.body;

    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    if (!tenant) return next(new ApiError(404, 'Tenant not found'));

    res.json({
      success: true,
      message: 'Tenant updated successfully',
      data: tenant
    });
  } catch (err) {
    next(err);
  }
};

// ===============================
// UPDATE TENANT STATUS
// ===============================
exports.updateTenantStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    const allowed = ['active', 'inactive', 'suspended', 'cancelled'];
    if (!allowed.includes(status)) return next(new ApiError(400, 'Invalid status'));

    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );

    if (!tenant) return next(new ApiError(404, 'Tenant not found'));

    res.json({
      success: true,
      message: 'Status updated successfully',
      data: tenant
    });
  } catch (err) {
    next(err);
  }
};

// ===============================
// UPDATE SUBSCRIPTION PLAN
// ===============================
exports.updatePlan = async (req, res, next) => {
  try {
    const { plan } = req.body;

    const allowedPlans = ['free', 'basic', 'pro', 'enterprise'];
    if (!allowedPlans.includes(plan)) return next(new ApiError(400, 'Invalid plan'));

    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      { plan },
      { new: true }
    );

    if (!tenant) return next(new ApiError(404, 'Tenant not found'));

    res.json({
      success: true,
      message: 'Plan updated successfully',
      data: tenant
    });
  } catch (err) {
    next(err);
  }
};

// ===============================
// UPDATE PRICING
// ===============================
exports.updatePricing = async (req, res, next) => {
  try {
    const { pricing } = req.body;

    if (!pricing || typeof pricing !== 'object') return next(new ApiError(400, 'Pricing data required'));

    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      { pricing },
      { new: true }
    );

    if (!tenant) return next(new ApiError(404, 'Tenant not found'));

    res.json({
      success: true,
      message: 'Pricing updated successfully',
      data: tenant
    });
  } catch (err) {
    next(err);
  }
};

// ===============================
// UPDATE APPROVAL STATUS
// ===============================
exports.updateApprovalStatus = async (req, res, next) => {
  try {
    const { approvalStatus, rejectionReason } = req.body;

    const allowed = ['pending', 'approved', 'rejected', 'under_review'];
    if (!allowed.includes(approvalStatus)) return next(new ApiError(400, 'Invalid approval status'));

    const update = { approvalStatus };

    if (approvalStatus === 'approved') {
      update.approvedAt = new Date();
      update.status = 'active';
    } else if (approvalStatus === 'rejected') {
      update.rejectionReason = rejectionReason;
      update.status = 'inactive';
    }

    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true }
    );

    if (!tenant) return next(new ApiError(404, 'Tenant not found'));

    res.json({
      success: true,
      message: 'Approval status updated',
      data: tenant
    });
  } catch (err) {
    next(err);
  }
};

// ===============================
// GET TENANT STATISTICS
// ===============================
exports.getTenantStatistics = async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) return next(new ApiError(404, 'Tenant not found'));

    const stats = {
      currentCounts: tenant.currentCounts,
      capacity: tenant.capacity,
      monthlyBill: tenant.monthlyBill,
      utilizationRate: {
        staff: tenant.capacity.expectedStaff ? ((tenant.currentCounts.staff / tenant.capacity.expectedStaff) * 100).toFixed(2) : '0',
        children: tenant.capacity.expectedChildren ? ((tenant.currentCounts.children / tenant.capacity.expectedChildren) * 100).toFixed(2) : '0'
      }
    };

    res.json({
      success: true,
      data: stats
    });
  } catch (err) {
    next(err);
  }
};

// ===============================
// DELETE TENANT
// ===============================
exports.deleteTenant = async (req, res, next) => {
  try {
    const tenant = await Tenant.findByIdAndDelete(req.params.id);
    if (!tenant) return next(new ApiError(404, 'Tenant not found'));

    res.json({
      success: true,
      message: 'Tenant deleted successfully'
    });
  } catch (err) {
    next(err);
  }
};
