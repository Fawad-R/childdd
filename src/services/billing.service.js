
// ============================================================================
// BILLING SERVICE
// ============================================================================

// services/billing.service.js
const { Tenant,  } = require('../models/Tenant');
const { TenantBilling,  } = require('../models/TenantBilling');
const { ParentInvoice,  } = require('../models/Payment');
const emailService = require('./email.service');

class BillingService {
  async generateTenantBilling(tenantId, month, year, generatedBy) {
    const tenant = await Tenant.findById(tenantId);
    
    if (!tenant) {
      throw new Error('Tenant not found');
    }
    
    // Check if billing already exists for this period
    const existing = await TenantBilling.findOne({
      tenantId,
      'billingPeriod.month': month,
      'billingPeriod.year': year
    });
    
    if (existing) {
      throw new Error('Billing already exists for this period');
    }
    
    // Calculate breakdown
    const breakdown = {
      staffCount: tenant.currentCounts.staff,
      staffRate: tenant.pricing.pricePerStaff,
      staffTotal: tenant.currentCounts.staff * tenant.pricing.pricePerStaff,
      
      childrenCount: tenant.currentCounts.children,
      childrenRate: tenant.pricing.pricePerChild,
      childrenTotal: tenant.currentCounts.children * tenant.pricing.pricePerChild,
      
      adminCount: tenant.currentCounts.admins,
      adminRate: tenant.pricing.pricePerAdmin,
      adminTotal: tenant.currentCounts.admins * tenant.pricing.pricePerAdmin
    };
    
    const subtotal = breakdown.staffTotal + breakdown.childrenTotal + breakdown.adminTotal;
    const tax = {
      rate: 0.1, // 10% tax
      amount: subtotal * 0.1
    };
    const total = subtotal + tax.amount;
    
    // Generate invoice number
    const invoiceNumber = `TB-${year}${String(month).padStart(2, '0')}-${tenant.subdomain.toUpperCase()}`;
    
    // Calculate due date (15 days from now)
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 15);
    
    const billing = await TenantBilling.create({
      tenantId,
      billingPeriod: { month, year },
      invoiceNumber,
      breakdown,
      subtotal,
      tax,
      total,
      dueDate,
      generatedBy
    });
    
    // Update tenant billing dates
    tenant.billing.lastBillingDate = new Date();
    tenant.billing.nextBillingDate = new Date(year, month, 1); // Next month
    await tenant.save();
    
    return billing;
  }
  
  async sendTenantInvoice(billing) {
    const tenant = await Tenant.findById(billing.tenantId);
    
    await emailService.sendTenantInvoice(
      tenant.contact.email,
      {
        invoiceNumber: billing.invoiceNumber,
        total: billing.total,
        dueDate: billing.dueDate,
        breakdown: billing.breakdown
      }
    );
  }
  
  async generateParentInvoice(parentId, childId, tenantId, billingPeriod, lineItems) {
    const subtotal = lineItems.reduce((sum, item) => sum + item.amount, 0);
    const tax = {
      rate: 0.1,
      amount: subtotal * 0.1
    };
    const total = subtotal + tax.amount;
    
    // Generate invoice number
    const date = new Date();
    const invoiceNumber = `PI-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    
    const dueDate = new Date(billingPeriod.endDate);
    dueDate.setDate(dueDate.getDate() + 15);
    
    const invoice = await ParentInvoice.create({
      tenantId,
      parentId,
      childId,
      invoiceNumber,
      billingPeriod,
      lineItems,
      subtotal,
      tax,
      total,
      dueDate,
      sentAt: new Date()
    });
    
    return invoice;
  }
  
  async sendParentInvoice(invoice) {
    const parent = await User.findById(invoice.parentId);
    const child = await Child.findById(invoice.childId);
    
    await emailService.sendParentInvoice(
      parent.email,
      {
        invoiceNumber: invoice.invoiceNumber,
        childName: child.fullName,
        total: invoice.total,
        dueDate: invoice.dueDate,
        lineItems: invoice.lineItems
      }
    );
  }
  
  async processPayment(invoiceId, paymentData) {
    // This would integrate with Stripe or other payment gateway
    // For now, basic implementation
    
    const { Payment } = require('../models');
    
    const payment = await Payment.create({
      ...paymentData,
      invoiceId,
      status: 'completed',
      paymentDate: new Date()
    });
    
    // Update invoice status
    if (paymentData.invoiceModel === 'ParentInvoice') {
      await ParentInvoice.findByIdAndUpdate(invoiceId, {
        status: 'paid',
        paidAt: new Date(),
        paidAmount: paymentData.amount
      });
    } else {
      await TenantBilling.findByIdAndUpdate(invoiceId, {
        status: 'paid',
        paidAt: new Date(),
        paidAmount: paymentData.amount
      });
    }
    
    return payment;
  }
}

module.exports = new BillingService();
