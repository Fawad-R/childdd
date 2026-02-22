// controllers/superadmin/invoice.controller.js
const TenantBilling = require('../../models/TenantBilling');
const Tenant = require('../../models/Tenant');
const User = require('../../models/User');
const Child = require('../../models/Child');
const InvoiceService = require('../../services/invoice.service');
const ApiError = require('../../utils/ApiError');
const PlatformSettings = require('../../models/PlatformSettings');

// Get all invoices (now using TenantBilling)
exports.getAllInvoices = async (req, res, next) => {
  try {
    const { status, tenantId, page = 1, limit = 20, search } = req.query;

    const query = {};
    if (status) query.status = status;
    if (tenantId) query.tenantId = tenantId;
    
    if (search) {
      query.invoiceNumber = { $regex: search, $options: 'i' };
    }

    const invoices = await TenantBilling.find(query)
      .populate('tenantId', 'name contact location')
      .populate('generatedBy', 'profile.firstName profile.lastName')
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .sort({ createdAt: -1 });

    const count = await TenantBilling.countDocuments(query);

    res.json({
      success: true,
      data: {
        invoices,
        totalPages: Math.ceil(count / limit),
        currentPage: Number(page),
        total: count
      }
    });
  } catch (err) {
    next(err);
  }
};

// Get invoices for specific tenant
exports.getTenantInvoices = async (req, res, next) => {
  try {
    const { tenantId } = req.params;
    const { status } = req.query;
    
    const query = { tenantId: tenantId };
    if (status) query.status = status;

    const invoices = await TenantBilling.find(query)
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: invoices
    });
  } catch (err) {
    next(err);
  }
};

// Generate invoice for tenant (now creates TenantBilling)
exports.generateInvoice = async (req, res, next) => {
  try {
    const { tenantId } = req.params;
    const { billingPeriod } = req.body;

    // Extract month and year from billingPeriod
    const startDate = new Date(billingPeriod.startDate);
    const month = startDate.getMonth() + 1;
    const year = startDate.getFullYear();

    // Check if billing already exists for this period
    const existing = await TenantBilling.findOne({
      tenantId,
      'billingPeriod.month': month,
      'billingPeriod.year': year
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Billing for this period already exists',
        data: existing
      });
    }

    // Generate the billing
    const billing = await generateBillingForTenant(
      tenantId,
      month,
      year,
      req.user._id
    );

    res.status(201).json({
      success: true,
      message: 'Invoice generated successfully',
      data: billing
    });
  } catch (err) {
    next(err);
  }
};

// Helper function to generate billing
async function generateBillingForTenant(tenantId, month, year, generatedByUserId) {
  const tenant = await Tenant.findById(tenantId);

  if (!tenant) {
    throw new ApiError(404, 'Tenant not found');
  }

  // =============================
  // COUNT ACTIVE USERS
  // =============================

  let staffCount = await User.countDocuments({
    tenantId,
    role: 'staff',
    status: 'active'
  });

  if (staffCount === 0) {
    staffCount = await User.countDocuments({
      tenant: tenantId,
      role: 'staff',
      status: 'active'
    });
  }

  let childrenCount = await Child.countDocuments({
    tenantId,
    status: { $in: ['active', 'enrolled'] }
  });

  if (childrenCount === 0) {
    childrenCount = await Child.countDocuments({
      tenant: tenantId,
      status: { $in: ['active', 'enrolled'] }
    });
  }

  let adminCount = await User.countDocuments({
    tenantId,
    role: 'admin',
    status: 'active'
  });

  if (adminCount === 0) {
    adminCount = await User.countDocuments({
      tenant: tenantId,
      role: 'admin',
      status: 'active'
    });
  }

  // Fallback to stored currentCounts if everything is 0
  if (staffCount === 0 && childrenCount === 0 && adminCount === 0) {
    staffCount = tenant.currentCounts?.staff || 0;
    childrenCount = tenant.currentCounts?.children || 0;
    adminCount = tenant.currentCounts?.admins || 0;
  }

  // =============================
  // PLATFORM PRICING RESOLUTION
  // =============================

  const platformSettings = await PlatformSettings.findOne();

  if (!platformSettings) {
    throw new ApiError(500, 'Platform settings not found');
  }

  // Check if custom pricing exists for this tenant
  const customPricing = platformSettings.customPricingOptions.find(
    cp => String(cp.applicableTo) === String(tenant._id)
  );

  // Use custom pricing if exists, otherwise base pricing
  const effectivePricing = customPricing || platformSettings.basePricing;

  const STAFF_RATE = effectivePricing.pricePerStaff || 0;
  const CHILDREN_RATE = effectivePricing.pricePerChild || 0;
  const ADMIN_RATE = effectivePricing.pricePerAdmin || 0;

  // =============================
  // CALCULATIONS
  // =============================

  const staffTotal = staffCount * STAFF_RATE;
  const childrenTotal = childrenCount * CHILDREN_RATE;
  const adminTotal = adminCount * ADMIN_RATE;

  const subtotal = staffTotal + childrenTotal + adminTotal;

  const taxRate = parseFloat(process.env.TAX_RATE || 0);
  const taxAmount = subtotal * (taxRate / 100);

  const total = subtotal + taxAmount;

  // =============================
  // INVOICE METADATA
  // =============================

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 15);

  const count = await TenantBilling.countDocuments();
  const invoiceNumber = `TB-${year}${String(month).padStart(2, '0')}-${String(count + 1).padStart(5, '0')}`;

  // =============================
  // CREATE BILLING RECORD
  // =============================

  const billing = await TenantBilling.create({
    tenantId,
    invoiceNumber,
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
    pricingSnapshot: {
      pricePerStaff: STAFF_RATE,
      pricePerChild: CHILDREN_RATE,
      pricePerAdmin: ADMIN_RATE,
      customPricingApplied: !!customPricing
    },
    subtotal,
    tax: {
      rate: taxRate,
      amount: taxAmount
    },
    total,
    dueDate,
    generatedBy: generatedByUserId
  });

  // =============================
  // UPDATE TENANT PENDING AMOUNT
  // =============================

  await Tenant.findByIdAndUpdate(tenantId, {
    $inc: { 'platformPaymentStats.pendingAmount': total }
  });

  return billing;
}

// Mark invoice as paid (manual payment)
exports.markInvoiceAsPaid = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    const { paymentMethod, transactionId, notes, paidAmount } = req.body;

    const billing = await TenantBilling.findById(invoiceId);
    if (!billing) {
      return next(new ApiError(404, 'Billing not found'));
    }

    if (billing.status === 'paid') {
      return next(new ApiError(400, 'Billing already marked as paid'));
    }

    billing.status = 'paid';
    billing.paidAt = new Date();
    billing.paidAmount = paidAmount || billing.total;
    billing.paymentMethod = paymentMethod || 'other';
    if (notes) billing.notes = notes;
    if (transactionId) billing.stripePaymentIntentId = transactionId;

    await billing.save();

    // Update tenant's payment stats
    await Tenant.findByIdAndUpdate(billing.tenantId, {
      $inc: { 
        'platformPaymentStats.totalPaid': billing.paidAmount,
        'platformPaymentStats.pendingAmount': -billing.total
      },
      $set: {
        'platformPaymentStats.lastPaymentDate': new Date()
      }
    });

    res.json({
      success: true,
      message: 'Invoice marked as paid',
      data: billing
    });
  } catch (err) {
    next(err);
  }
};

// Download invoice PDF
exports.downloadInvoicePDF = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    
    const billing = await TenantBilling.findById(invoiceId).populate('tenantId');
    if (!billing) {
      return next(new ApiError(404, 'Billing not found'));
    }

    // Generate PDF using your PDF service
    const pdfUrl = await InvoiceService.generateTenantBillingPDF(billing);
    
    res.json({
      success: true,
      data: { pdfUrl }
    });
  } catch (err) {
    next(err);
  }
};

// Cancel invoice
exports.cancelInvoice = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    const { reason } = req.body;

    const billing = await TenantBilling.findById(invoiceId);
    if (!billing) {
      return next(new ApiError(404, 'Billing not found'));
    }
    
    if (billing.status === 'paid') {
      return next(new ApiError(400, 'Cannot cancel paid billing'));
    }

    const previousTotal = billing.total;
    
    billing.status = 'cancelled';
    billing.notes = reason;
    await billing.save();

    // Update tenant's pending amount
    await Tenant.findByIdAndUpdate(billing.tenantId, {
      $inc: { 'platformPaymentStats.pendingAmount': -previousTotal }
    });

    res.json({
      success: true,
      message: 'Invoice cancelled',
      data: billing
    });
  } catch (err) {
    next(err);
  }
};