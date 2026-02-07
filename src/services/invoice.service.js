// services/invoice.service.js
const Invoice = require('../models/Invoice');
const Tenant = require('../models/Tenant');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

class InvoiceService {
  /**
   * Generate invoice for a tenant
   */
  async generateInvoice(tenantId, billingPeriod, createdBy) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) throw new Error('Tenant not found');

    const lineItems = this._calculateLineItems(tenant);
    const subtotal = lineItems.reduce((sum, item) => sum + item.amount, 0);
    const tax = 0; // Add tax calculation if needed
    const total = subtotal + tax;

    // Set due date (e.g., 15 days from issue)
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 15);

    const invoice = await Invoice.create({
      tenant: tenantId,
      billingPeriod,
      lineItems,
      subtotal,
      tax,
      total,
      dueDate,
      createdBy,
      status: 'pending'
    });

    // Update tenant's pending amount
    await Tenant.findByIdAndUpdate(tenantId, {
      $inc: { 'platformPaymentStats.pendingAmount': total }
    });

    return invoice;
  }

  /**
   * Calculate line items based on tenant usage
   */
  _calculateLineItems(tenant) {
    const items = [];
    const { currentCounts, pricing, plan } = tenant;

    if (plan === 'basic' || plan === 'custom') {
      // Usage-based pricing
      if (currentCounts.staff > 0) {
        items.push({
          description: `Staff Members (${currentCounts.staff})`,
          quantity: currentCounts.staff,
          unitPrice: pricing.pricePerStaff,
          amount: currentCounts.staff * pricing.pricePerStaff
        });
      }

      if (currentCounts.children > 0) {
        items.push({
          description: `Children Enrolled (${currentCounts.children})`,
          quantity: currentCounts.children,
          unitPrice: pricing.pricePerChild,
          amount: currentCounts.children * pricing.pricePerChild
        });
      }

      if (currentCounts.admins > 0) {
        items.push({
          description: `Admin Users (${currentCounts.admins})`,
          quantity: currentCounts.admins,
          unitPrice: pricing.pricePerAdmin,
          amount: currentCounts.admins * pricing.pricePerAdmin
        });
      }
    } else {
      // Subscription tier pricing
      items.push({
        description: `${plan.charAt(0).toUpperCase() + plan.slice(1)} Plan`,
        quantity: 1,
        unitPrice: tenant.monthlyBill,
        amount: tenant.monthlyBill
      });
    }

    return items;
  }

  /**
   * Mark invoice as paid
   */
  async markAsPaid(invoiceId, paymentDetails, paidBy) {
    const invoice = await Invoice.findById(invoiceId).populate('tenant');
    if (!invoice) throw new Error('Invoice not found');
    if (invoice.status === 'paid') throw new Error('Invoice already paid');

    const updateData = {
      status: 'paid',
      'payment.method': paymentDetails.method,
      'payment.paidAt': new Date(),
      'payment.paidAmount': paymentDetails.amount || invoice.total,
      'payment.transactionId': paymentDetails.transactionId,
      'payment.notes': paymentDetails.notes
    };

    const updatedInvoice = await Invoice.findByIdAndUpdate(
      invoiceId,
      updateData,
      { new: true }
    );

    // Update tenant revenue stats (only for paid invoices)
    await Tenant.findByIdAndUpdate(invoice.tenant._id, {
      $inc: {
        'revenueStats.totalRevenue': invoice.total,
        'revenueStats.paymentCount': 1,
        'platformPaymentStats.totalPaid': invoice.total,
        'platformPaymentStats.paymentCount': 1,
        'platformPaymentStats.pendingAmount': -invoice.total
      },
      $set: {
        'revenueStats.lastPaymentDate': new Date(),
        'platformPaymentStats.lastPaymentDate': new Date()
      }
    });

    return updatedInvoice;
  }

  /**
   * Generate PDF for invoice
   */
  async generatePDF(invoiceId) {
    const invoice = await Invoice.findById(invoiceId)
      .populate('tenant')
      .populate('createdBy');

    if (!invoice) throw new Error('Invoice not found');

    const doc = new PDFDocument({ margin: 50 });
    const filename = `invoice-${invoice.invoiceNumber}.pdf`;
    const filepath = path.join(__dirname, '../public/invoices', filename);

    // Ensure directory exists
    if (!fs.existsSync(path.dirname(filepath))) {
      fs.mkdirSync(path.dirname(filepath), { recursive: true });
    }

    const stream = fs.createWriteStream(filepath);
    doc.pipe(stream);

    // Header
    doc.fontSize(20).text('INVOICE', { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).text(`Invoice Number: ${invoice.invoiceNumber}`);
    doc.text(`Issue Date: ${invoice.issuedDate.toDateString()}`);
    doc.text(`Due Date: ${invoice.dueDate.toDateString()}`);
    doc.moveDown();

    // Tenant Info
    doc.fontSize(12).text('Bill To:', { underline: true });
    doc.fontSize(10).text(invoice.tenant.name);
    doc.text(invoice.tenant.contact.email);
    if (invoice.tenant.location) {
      doc.text(`${invoice.tenant.location.address}, ${invoice.tenant.location.city}`);
    }
    doc.moveDown(2);

    // Table Header
    const tableTop = doc.y;
    doc.fontSize(10).text('Description', 50, tableTop, { bold: true });
    doc.text('Quantity', 250, tableTop);
    doc.text('Unit Price', 350, tableTop);
    doc.text('Amount', 450, tableTop);
    doc.moveDown();

    // Line Items
    let position = doc.y;
    invoice.lineItems.forEach(item => {
      doc.text(item.description, 50, position);
      doc.text(item.quantity.toString(), 250, position);
      doc.text(`$${item.unitPrice.toFixed(2)}`, 350, position);
      doc.text(`$${item.amount.toFixed(2)}`, 450, position);
      position += 20;
    });

    // Totals
    doc.moveDown(2);
    const totalsX = 350;
    doc.text(`Subtotal:`, totalsX, doc.y);
    doc.text(`$${invoice.subtotal.toFixed(2)}`, 450, doc.y - 12);
    doc.moveDown(0.5);
    
    if (invoice.tax > 0) {
      doc.text(`Tax:`, totalsX, doc.y);
      doc.text(`$${invoice.tax.toFixed(2)}`, 450, doc.y - 12);
      doc.moveDown(0.5);
    }
    
    doc.fontSize(12).text(`Total:`, totalsX, doc.y, { bold: true });
    doc.text(`$${invoice.total.toFixed(2)}`, 450, doc.y - 14);

    // Payment Status
    doc.moveDown(2);
    doc.fontSize(10);
    if (invoice.status === 'paid') {
      doc.fillColor('green').text(`Status: PAID`, { align: 'center' });
      doc.fillColor('black').text(`Paid on: ${invoice.payment.paidAt.toDateString()}`, { align: 'center' });
    } else {
      doc.fillColor('orange').text(`Status: ${invoice.status.toUpperCase()}`, { align: 'center' });
    }

    doc.end();

    return new Promise((resolve, reject) => {
      stream.on('finish', () => {
        Invoice.findByIdAndUpdate(invoiceId, { pdfUrl: `/invoices/${filename}` })
          .then(() => resolve(`/invoices/${filename}`))
          .catch(reject);
      });
      stream.on('error', reject);
    });
  }

  /**
   * Auto-generate monthly invoices
   */
  async autoGenerateMonthlyInvoices() {
    const tenants = await Tenant.find({
      status: 'active',
      'billing.autoGenerateInvoice': true
    });

    const startDate = new Date();
    startDate.setDate(1);
    startDate.setHours(0, 0, 0, 0);

    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 1);
    endDate.setDate(0);
    endDate.setHours(23, 59, 59, 999);

    const results = [];
    for (const tenant of tenants) {
      try {
        const invoice = await this.generateInvoice(
          tenant._id,
          { startDate, endDate },
          null // System generated
        );
        results.push({ tenantId: tenant._id, success: true, invoiceId: invoice._id });
      } catch (error) {
        results.push({ tenantId: tenant._id, success: false, error: error.message });
      }
    }

    return results;
  }
}

module.exports = new InvoiceService();