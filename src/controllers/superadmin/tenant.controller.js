// ============================================================================
// SUPERADMIN CONTROLLERS
// ============================================================================

// controllers/superadmin/tenant.controller.js
const { Tenant} = require('../../models/Tenant');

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
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });
    
    const count = await Tenant.countDocuments(query);
    
    res.json({
      success: true,
      data: {
        tenants,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        total: count
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getTenantById = async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.id)
      .populate('owner')
      .populate('approvedBy');
    
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    res.json({
      success: true,
      data: tenant
    });
  } catch (error) {
    next(error);
  }
};

exports.createTenant = async (req, res, next) => {
  try {
    const tenantData = req.body;
    
    const tenant = await Tenant.create(tenantData);
    
    res.status(201).json({
      success: true,
      message: 'Tenant created successfully',
      data: tenant
    });
  } catch (error) {
    next(error);
  }
};

exports.updateTenant = async (req, res, next) => {
  try {
    const updates = req.body;
    
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );
    
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Tenant updated successfully',
      data: tenant
    });
  } catch (error) {
    next(error);
  }
};

exports.updateTenantStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    
    res.json({
      success: true,
      message: 'Status updated successfully',
      data: tenant
    });
  } catch (error) {
    next(error);
  }
};

exports.updatePricing = async (req, res, next) => {
  try {
    const { pricing } = req.body;
    
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      { pricing },
      { new: true }
    );
    
    res.json({
      success: true,
      message: 'Pricing updated successfully',
      data: tenant
    });
  } catch (error) {
    next(error);
  }
};

exports.getTenantStatistics = async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.id);
    
    const stats = {
      currentCounts: tenant.currentCounts,
      capacity: tenant.capacity,
      monthlyBill: tenant.monthlyBill,
      utilizationRate: {
        staff: (tenant.currentCounts.staff / tenant.capacity.expectedStaff * 100).toFixed(2),
        children: (tenant.currentCounts.children / tenant.capacity.expectedChildren * 100).toFixed(2)
      }
    };
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteTenant = async (req, res, next) => {
  try {
    const tenant = await Tenant.findByIdAndDelete(req.params.id);
    
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Tenant deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

