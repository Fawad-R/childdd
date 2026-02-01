// src/services/billing.service.js
const ParentInvoice = require('../models/Billing');
const TenantBilling = require('../models/TenantBilling');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Child = require('../models/Child');
const ApiError = require('../utils/ApiError');

class BillingService {
  /**
   * ================================================================
   * PARENT INVOICE GENERATION
   * ================================================================
   */

  /**
   * Generate invoice number
   */
  generateInvoiceNumber(type = 'PI') {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `${type}-${timestamp}-${random}`;
  }

  /**
   * Create parent invoice
   */
  async createParentInvoice(data) {
    const {
      tenantId,
      parentId,
      childId,
      billingPeriod,
      lineItems,
      dueDate,
      generatedBy
    } = data;

    // Calculate totals
    const subtotal = lineItems.reduce((sum, item) => sum + item.amount, 0);
    const taxAmount = data.tax?.amount || 0;
    const discountAmount = data.discount?.amount || 0;
    const total = subtotal + taxAmount - discountAmount;

    const invoice = await ParentInvoice.create({
      tenantId,
      parentId,
      childId,
      invoiceNumber: this.generateInvoiceNumber('PI'),
      billingPeriod,
      lineItems,
      subtotal,
      tax: {
        rate: data.tax?.rate || 0,
        amount: taxAmount
      },
      discount: {
        amount: discountAmount,
        reason: data.discount?.reason || ''
      },
      total,
      status: 'pending',
      dueDate: dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      generatedBy,
      notes: data.notes || ''
    });

    return invoice;
  }

  /**
   * Generate monthly invoice for a child
   */
  async generateMonthlyParentInvoice(childId, month, year) {
    const child = await Child.findById(childId)
      .populate('parentId')
      .populate('tenantId');

    if (!child) throw new ApiError(404, 'Child not found');

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    // Get tuition fee (from child's enrollment or tenant settings)
    const tuitionFee = child.tuitionFee || 1000; // Default or from settings

    const lineItems = [
      {
        description: `Monthly tuition for ${child.firstName} ${child.lastName}`,
        quantity: 1,
        rate: tuitionFee,
        amount: tuitionFee,
        category: 'tuition'
      }
    ];

    // Add additional charges if any (meals, activities, etc.)
    // This would come from attendance records, meal logs, etc.

    return await this.createParentInvoice({
      tenantId: child.tenantId._id,
      parentId: child.parentId._id,
      childId: child._id,
      billingPeriod: { startDate, endDate },
      lineItems,
      dueDate: new Date(year, month, 5), // Due on 5th of next month
      generatedBy: null // System generated
    });
  }

  /**
   * ================================================================
   * TENANT BILLING GENERATION (SuperAdmin → Admin)
   * ================================================================
   */

  /**
   * Generate monthly billing for tenant
   */
  async generateTenantBilling(tenantId, month, year) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) throw new ApiError(404, 'Tenant not found');

    // Get current counts
    const staffCount = await User.countDocuments({
      tenantId,
      role: 'staff',
      status: 'active'
    });

    const adminCount = await User.countDocuments({
      tenantId,
      role: 'admin',
      status: 'active'
    });

    const childrenCount = await Child.countDocuments({
      tenantId,
      status: 'active'
    });

    // Update tenant current counts
    tenant.currentCounts = {
      staff: staffCount,
      children: childrenCount,
      admins: adminCount
    };
    await tenant.save();

    // Calculate charges
    const staffTotal = staffCount * tenant.pricing.pricePerStaff;
    const childrenTotal = childrenCount * tenant.pricing.pricePerChild;
    const adminTotal = adminCount * tenant.pricing.pricePerAdmin;
    const subtotal = staffTotal + childrenTotal + adminTotal;

    // Tax calculation (if applicable)
    const taxRate = 0; // Set your tax rate
    const taxAmount = subtotal * taxRate;

    const billing = await TenantBilling.create({
      tenantId,
      billingPeriod: { month, year },
      invoiceNumber: this.generateInvoiceNumber('TB'),
      breakdown: {
        staffCount,
        staffRate: tenant.pricing.pricePerStaff,
        staffTotal,
        childrenCount,
        childrenRate: tenant.pricing.pricePerChild,
        childrenTotal,
        adminCount,
        adminRate: tenant.pricing.pricePerAdmin,
        adminTotal
      },
      subtotal,
      tax: {
        rate: taxRate,
        amount: taxAmount
      },
      total: subtotal + taxAmount,
      status: 'pending',
      dueDate: new Date(year, month, 1), // Due on 1st of next month
      generatedBy: null // System generated
    });

    return billing;
  }

  /**
   * Generate billing for all active tenants
   */
  async generateAllTenantBillings(month, year) {
    const tenants = await Tenant.find({
      status: 'active',
      approvalStatus: 'approved'
    });

    const billings = [];

    for (const tenant of tenants) {
      try {
        const billing = await this.generateTenantBilling(tenant._id, month, year);
        billings.push(billing);
      } catch (error) {
        console.error(`Error generating billing for tenant ${tenant._id}:`, error);
      }
    }

    return billings;
  }

  /**
   * ================================================================
   * INVOICE MANAGEMENT
   * ================================================================
   */

  /**
   * Mark invoice as paid
   */
  async markInvoiceAsPaid(invoiceId, modelType = 'ParentInvoice') {
    const Model = modelType === 'ParentInvoice' ? ParentInvoice : TenantBilling;
    
    const invoice = await Model.findById(invoiceId);
    if (!invoice) throw new ApiError(404, 'Invoice not found');

    invoice.status = 'paid';
    invoice.paidAt = new Date();
    invoice.paidAmount = invoice.total;
    
    await invoice.save();
    return invoice;
  }

  /**
   * Send invoice reminder
   */
  async sendInvoiceReminder(invoiceId) {
    const invoice = await ParentInvoice.findById(invoiceId)
      .populate('parentId');

    if (!invoice) throw new ApiError(404, 'Invoice not found');

    // Add reminder record
    invoice.reminders.push({
      sentAt: new Date(),
      method: 'email'
    });
    await invoice.save();

    // TODO: Send actual email/notification
    console.log(`Reminder sent to ${invoice.parentId.email}`);

    return invoice;
  }

  /**
   * Check and mark overdue invoices
   */
  async checkOverdueInvoices() {
    const now = new Date();

    // Update parent invoices
    await ParentInvoice.updateMany(
      {
        status: 'pending',
        dueDate: { $lt: now }
      },
      {
        status: 'overdue'
      }
    );

    // Update tenant billings
    await TenantBilling.updateMany(
      {
        status: 'pending',
        dueDate: { $lt: now }
      },
      {
        status: 'overdue'
      }
    );

    console.log('Overdue invoices updated');
  }

  /**
   * Get invoice statistics
   */
  async getInvoiceStats(tenantId, startDate, endDate) {
    const parentInvoices = await ParentInvoice.aggregate([
      {
        $match: {
          tenantId: tenantId,
          createdAt: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$total' }
        }
      }
    ]);

    return {
      parentInvoices
    };
  }
}

module.exports = new BillingService();