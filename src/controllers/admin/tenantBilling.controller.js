// src/controllers/admin/tenantBilling.controller.js
const TenantBilling = require('../../models/TenantBilling');
const Tenant = require('../../models/Tenant');
const User = require('../../models/User');
const Child = require('../../models/Child');
const ApiError = require('../../utils/ApiError');
const { successResponse } = require('../../utils/responseHandler');

class TenantBillingController {
  /**
   * Get current month billing for logged-in admin's tenant
   */
  async getCurrentBilling(req, res) {
    const tenantId = req.user.tenantId;

    if (!tenantId) {
      throw new ApiError(400, 'User not associated with a tenant');
    }

    const currentDate = new Date();
    const currentMonth = currentDate.getMonth() + 1;
    const currentYear = currentDate.getFullYear();

    // Try to find current month's billing
    let billing = await TenantBilling.findOne({
      tenantId,
      'billingPeriod.month': currentMonth,
      'billingPeriod.year': currentYear
    }).populate('tenantId');

    // If not found, find the most recent pending billing
    if (!billing) {
      billing = await TenantBilling.findOne({
        tenantId,
        status: 'pending'
      })
      .sort({ createdAt: -1 })
      .populate('tenantId');
    }

    successResponse(res, billing, 'Current billing retrieved');
  }

  /**
   * Get billing history for logged-in admin's tenant
   */
  async getBillingHistory(req, res) {
    const tenantId = req.user.tenantId;
    const { limit = 12, page = 1 } = req.query;

    if (!tenantId) {
      throw new ApiError(400, 'User not associated with a tenant');
    }
    console.log('tenantId',tenantId)
    const billings = await TenantBilling.find({ tenantId })
      // .sort({ 'billingPeriod.year': -1, 'billingPeriod.month': -1 })
      // .limit(parseInt(limit))
      // .skip((parseInt(page) - 1) * parseInt(limit))
      .populate('tenantId');
    console.log('billings',billings)
    const total = await TenantBilling.countDocuments({ tenantId });

    successResponse(res, {
      billings,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  }

  /**
   * Get specific billing by ID
   */
  async getBillingById(req, res) {
    const { billingId } = req.params;
    const tenantId = req.user.tenantId;

    const billing = await TenantBilling.findById(billingId).populate('tenantId');

    if (!billing) {
      throw new ApiError(404, 'Billing not found');
    }

    // Verify billing belongs to user's tenant
    if (billing.tenantId._id.toString() !== tenantId.toString()) {
      throw new ApiError(403, 'Access denied');
    }

    successResponse(res, billing, 'Billing retrieved');
  }

  /**
   * Request billing generation for current period
   */
  async requestBillingGeneration(req, res) {
    const tenantId = req.user.tenantId;

    if (!tenantId) {
      throw new ApiError(400, 'User not associated with a tenant');
    }

    const currentDate = new Date();
    const month = currentDate.getMonth() + 1;
    const year = currentDate.getFullYear();

    // Check if billing already exists
    const existing = await TenantBilling.findOne({
      tenantId,
      'billingPeriod.month': month,
      'billingPeriod.year': year
    });

    if (existing) {
      throw new ApiError(400, 'Billing for this period already exists');
    }

    // Generate billing
    const billing = await this.generateBillingForTenant(tenantId, month, year);

    successResponse(res, billing, 'Billing generated successfully');
  }

  /**
   * SUPERADMIN: Generate billing for all tenants
   */
  async generateAllTenantBilling(req, res) {
    const { month, year } = req.body;

    const currentDate = new Date();
    const targetMonth = month || currentDate.getMonth() + 1;
    const targetYear = year || currentDate.getFullYear();

    // Get all active tenants
    const tenants = await Tenant.find({ status: 'active' });

    const results = [];
    const errors = [];

    for (const tenant of tenants) {
      try {
        // Check if billing already exists
        const existing = await TenantBilling.findOne({
          tenantId: tenant._id,
          'billingPeriod.month': targetMonth,
          'billingPeriod.year': targetYear
        });

        if (existing) {
          results.push({
            tenantId: tenant._id,
            tenantName: tenant.name,
            status: 'already_exists',
            billing: existing
          });
          continue;
        }

        const billing = await this.generateBillingForTenant(
          tenant._id,
          targetMonth,
          targetYear
        );

        results.push({
          tenantId: tenant._id,
          tenantName: tenant.name,
          status: 'generated',
          billing
        });
      } catch (error) {
        errors.push({
          tenantId: tenant._id,
          tenantName: tenant.name,
          error: error.message
        });
      }
    }

    successResponse(res, {
      generated: results.length,
      errors: errors.length,
      results,
      errors
    }, 'Billing generation completed');
  }

  /**
   * SUPERADMIN: Generate billing for specific tenant
   */
  async generateTenantBilling(req, res) {
    const { tenantId } = req.params;
    const { month, year } = req.body;

    const currentDate = new Date();
    const targetMonth = month || currentDate.getMonth() + 1;
    const targetYear = year || currentDate.getFullYear();

    const billing = await this.generateBillingForTenant(
      tenantId,
      targetMonth,
      targetYear
    );

    successResponse(res, billing, 'Billing generated successfully');
  }

  /**
   * SUPERADMIN: Get all tenant billings
   */
  async getAllTenantBillings(req, res) {
    const {
      status,
      month,
      year,
      limit = 50,
      page = 1
    } = req.query;

    const query = {};

    if (status) query.status = status;
    if (month) query['billingPeriod.month'] = parseInt(month);
    if (year) query['billingPeriod.year'] = parseInt(year);

    const billings = await TenantBilling.find(query)
      .populate('tenantId')
      .sort({ 'billingPeriod.year': -1, 'billingPeriod.month': -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await TenantBilling.countDocuments(query);

    successResponse(res, {
      billings,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  }

  /**
   * Helper: Generate billing for a specific tenant
   */
  async generateBillingForTenant(tenantId, month, year) {
    const tenant = await Tenant.findById(tenantId);

    if (!tenant) {
      throw new ApiError(404, 'Tenant not found');
    }

    // Count staff (users with role 'staff')
    const staffCount = await User.countDocuments({
      tenantId,
      role: 'staff',
      status: 'active'
    });

    // Count children
    const childrenCount = await Child.countDocuments({
      tenantId,
      status: { $in: ['active', 'enrolled'] }
    });

    // Count admins
    const adminCount = await User.countDocuments({
      tenantId,
      role: 'admin',
      status: 'active'
    });

    // Get rates from environment or config
    const STAFF_RATE = parseFloat(process.env.STAFF_RATE || 5);
    const CHILDREN_RATE = parseFloat(process.env.CHILDREN_RATE || 5);
    const ADMIN_RATE = parseFloat(process.env.ADMIN_RATE || 10);

    const staffTotal = staffCount * STAFF_RATE;
    const childrenTotal = childrenCount * CHILDREN_RATE;
    const adminTotal = adminCount * ADMIN_RATE;

    const subtotal = staffTotal + childrenTotal + adminTotal;

    // Calculate tax if applicable
    const taxRate = parseFloat(process.env.TAX_RATE || 0);
    const taxAmount = subtotal * (taxRate / 100);

    const total = subtotal + taxAmount;

    // Set due date (e.g., 15 days from now)
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 15);

    const billing = await TenantBilling.create({
      tenantId,
      billingPeriod: {
        month,
        year
      },
      breakdown: {
        staffCount,
        staffRate: STAFF_RATE,
        staffTotal,
        childrenCount,
        childrenRate: CHILDREN_RATE,
        childrenTotal,
        adminCount,
        adminRate: ADMIN_RATE,
        adminTotal
      },
      subtotal,
      tax: {
        rate: taxRate,
        amount: taxAmount
      },
      total,
      dueDate,
      generatedBy: req?.user?._id
    });

    return billing;
  }
}

module.exports = new TenantBillingController();