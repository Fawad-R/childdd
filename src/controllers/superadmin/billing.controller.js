
// controllers/superadmin/billing.controller.js
const { TenantBilling } = require('../../models/TenantBilling');
const billingService = require('../../services/billing.service');

exports.getAllBillings = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    
    const query = {};
    if (status) query.status = status;
    
    const billings = await TenantBilling.find(query)
      .populate('tenantId', 'name contact')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });
    
    const count = await TenantBilling.countDocuments(query);
    
    res.json({
      success: true,
      data: {
        billings,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        total: count
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getTenantBillings = async (req, res, next) => {
  try {
    const billings = await TenantBilling.find({ 
      tenantId: req.params.tenantId 
    }).sort({ 'billingPeriod.year': -1, 'billingPeriod.month': -1 });
    
    res.json({
      success: true,
      data: billings
    });
  } catch (error) {
    next(error);
  }
};

exports.generateBilling = async (req, res, next) => {
  try {
    const { tenantId, month, year } = req.body;
    
    const billing = await billingService.generateTenantBilling(
      tenantId,
      month,
      year,
      req.user._id
    );
    
    res.status(201).json({
      success: true,
      message: 'Billing generated successfully',
      data: billing
    });
  } catch (error) {
    next(error);
  }
};

exports.getBillingById = async (req, res, next) => {
  try {
    const billing = await TenantBilling.findById(req.params.id)
      .populate('tenantId');
    
    res.json({
      success: true,
      data: billing
    });
  } catch (error) {
    next(error);
  }
};

exports.updateBillingStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    
    const billing = await TenantBilling.findByIdAndUpdate(
      req.params.id,
      { 
        status,
        ...(status === 'paid' && { paidAt: new Date() })
      },
      { new: true }
    );
    
    res.json({
      success: true,
      message: 'Billing status updated',
      data: billing
    });
  } catch (error) {
    next(error);
  }
};

exports.sendInvoice = async (req, res, next) => {
  try {
    const billing = await TenantBilling.findById(req.params.id)
      .populate('tenantId');
    
    await billingService.sendTenantInvoice(billing);
    
    res.json({
      success: true,
      message: 'Invoice sent successfully'
    });
  } catch (error) {
    next(error);
  }
};
