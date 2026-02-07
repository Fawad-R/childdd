// controllers/superadmin/invoice.controller.js
const TenantBilling = require('../../models/TenantBilling');
const Tenant = require('../../models/Tenant');
const User = require('../../models/User');
const Child = require('../../models/Child');
const InvoiceService = require('../../services/invoice.service');
const ApiError = require('../../utils/ApiError');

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

  console.log('=== TENANT DEBUG INFO ===');
  console.log('Tenant ID:', tenantId);
  console.log('Tenant pricing field:', tenant.pricing);
  console.log('Tenant basePricing field:', tenant.basePricing);
  console.log('Full tenant object keys:', Object.keys(tenant.toObject()));

  // Try counting with tenantId first
  let staffCount = await User.countDocuments({
    tenantId,
    role: 'staff',
    status: 'active'
  });

  // If no results, try with 'tenant' field
  if (staffCount === 0) {
    staffCount = await User.countDocuments({
      tenant: tenantId,
      role: 'staff',
      status: 'active'
    });
  }

  // Count children
  let childrenCount = await Child.countDocuments({
    tenantId,
    status: { $in: ['active', 'enrolled'] }
  });

  // If no results, try with 'tenant' field
  if (childrenCount === 0) {
    childrenCount = await Child.countDocuments({
      tenant: tenantId,
      status: { $in: ['active', 'enrolled'] }
    });
  }

  // Count admins
  let adminCount = await User.countDocuments({
    tenantId,
    role: 'admin',
    status: 'active'
  });

  // If no results, try with 'tenant' field
  if (adminCount === 0) {
    adminCount = await User.countDocuments({
      tenant: tenantId,
      role: 'admin',
      status: 'active'
    });
  }

  // If still 0, use the currentCounts from tenant object (as shown in frontend)
  if (staffCount === 0 && childrenCount === 0 && adminCount === 0) {
    staffCount = tenant.currentCounts?.staff || 0;
    childrenCount = tenant.currentCounts?.children || 0;
    adminCount = tenant.currentCounts?.admins || 0;
    console.log('Using currentCounts from tenant:', { staffCount, childrenCount, adminCount });
  }

  console.log('Final Counts:', { staffCount, childrenCount, adminCount });

  // Try multiple possible pricing field structures
  let STAFF_RATE = 0;
  let CHILDREN_RATE = 0;
  let ADMIN_RATE = 0;

  // Check different possible pricing structures
  if (tenant.pricing) {
    STAFF_RATE = tenant.pricing.pricePerStaff || tenant.pricing.staffRate || 0;
    CHILDREN_RATE = tenant.pricing.pricePerChild || tenant.pricing.childRate || tenant.pricing.childrenRate || 0;
    ADMIN_RATE = tenant.pricing.pricePerAdmin || tenant.pricing.adminRate || 0;
    console.log('Found rates in tenant.pricing:', { STAFF_RATE, CHILDREN_RATE, ADMIN_RATE });
  }

  // Fallback to basePricing if pricing doesn't exist or all rates are 0
  if (STAFF_RATE === 0 && CHILDREN_RATE === 0 && ADMIN_RATE === 0) {
    if (tenant.basePricing) {
      STAFF_RATE = tenant.basePricing.pricePerStaff || tenant.basePricing.staffRate || 0;
      CHILDREN_RATE = tenant.basePricing.pricePerChild || tenant.basePricing.childRate || tenant.basePricing.childrenRate || 0;
      ADMIN_RATE = tenant.basePricing.pricePerAdmin || tenant.basePricing.adminRate || 0;
      console.log('Found rates in tenant.basePricing:', { STAFF_RATE, CHILDREN_RATE, ADMIN_RATE });
    }
  }

  // Final fallback to environment variables
  if (STAFF_RATE === 0 && CHILDREN_RATE === 0 && ADMIN_RATE === 0) {
    STAFF_RATE = parseFloat(process.env.STAFF_RATE || 5);
    CHILDREN_RATE = parseFloat(process.env.CHILDREN_RATE || 5);
    ADMIN_RATE = parseFloat(process.env.ADMIN_RATE || 10);
    console.log('Using fallback rates from environment:', { STAFF_RATE, CHILDREN_RATE, ADMIN_RATE });
  }

  const staffTotal = staffCount * STAFF_RATE;
  const childrenTotal = childrenCount * CHILDREN_RATE;
  const adminTotal = adminCount * ADMIN_RATE;

  console.log('Calculation breakdown:', { staffTotal, childrenTotal, adminTotal });

  const subtotal = staffTotal + childrenTotal + adminTotal;

  // Calculate tax if applicable
  const taxRate = parseFloat(process.env.TAX_RATE || 0);
  const taxAmount = subtotal * (taxRate / 100);

  const total = subtotal + taxAmount;

  console.log('Final totals:', { subtotal, taxAmount, total });
  console.log('=== END DEBUG INFO ===');

  // Set due date (e.g., 15 days from now)
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 15);

  // Generate invoice number
  const count = await TenantBilling.countDocuments();
  const invoiceNumber = `TB-${year}${String(month).padStart(2, '0')}-${String(count + 1).padStart(5, '0')}`;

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
    subtotal,
    tax: {
      rate: taxRate,
      amount: taxAmount
    },
    total,
    dueDate,
    generatedBy: generatedByUserId
  });

  // Update tenant's pending amount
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