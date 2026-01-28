const ParentInvoice = require('../models/Billing');
const Child = require('../models/Child');
const Payment = require('../models/Payment');
const billingService = require('../services/billing.service');
const ApiError = require('../utils/ApiError');
const { successResponse } = require('../utils/responseHandler');
const { default: mongoose } = require("mongoose");
const Invoice = require("../models/Billing");
const Classroom = require("../models/Classroom");
const Plan = require("../models/Plan");

class InvoiceController {
  /**
   * Get all invoices for current parent
   */
  async getInvoices(req, res) {
    const { status, startDate, endDate, limit = 50, page = 1 } = req.query;

    const query = { parentId: req.user._id };

    // Filter by status
    if (status) {
      query.status = status;
    }

    // Filter by date range
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const invoices = await ParentInvoice.find(query)
      .populate('childId', 'firstName lastName avatar profile')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await ParentInvoice.countDocuments(query);

    successResponse(res, {
      invoices,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  }

  /**
   * Get invoice statistics
   */
  async getStats(req, res) {
    const parentId = req.user._id;

    // Calculate total outstanding
    const outstandingInvoices = await ParentInvoice.find({
      parentId,
      status: { $in: ['pending', 'overdue'] }
    });

    const totalOutstanding = outstandingInvoices.reduce(
      (sum, inv) => sum + inv.total,
      0
    );

    // Calculate amount paid
    const paidInvoices = await ParentInvoice.find({
      parentId,
      status: 'paid'
    });

    const amountPaid = paidInvoices.reduce(
      (sum, inv) => sum + inv.total,
      0
    );

    // Get next invoice date (next pending invoice)
    const nextInvoice = await ParentInvoice.findOne({
      parentId,
      status: 'pending'
    }).sort({ dueDate: 1 });

    successResponse(res, {
      totalOutstanding,
      amountPaid,
      nextInvoiceDate: nextInvoice?.dueDate || null
    });
  }

  /**
   * Get invoice by ID
   */
  async getInvoiceById(req, res) {
    const { invoiceId } = req.params;

    const invoice = await ParentInvoice.findOne({
      _id: invoiceId,
      parentId: req.user._id
    })
      .populate('childId', 'firstName lastName avatar profile')
      .populate('tenantId', 'name');

    if (!invoice) {
      throw new ApiError(404, 'Invoice not found');
    }

    successResponse(res, invoice);
  }

  /**
   * Request initial invoice for newly enrolled child
   */
  async requestInitialInvoice(req, res) {
    console.log('Requesting initial invoice',req.params,req.user);
    const { childId } = req.params;
    // const parentId = req.user._id;
    const parentId = req.user.id;

    // Verify child belongs to parent
    const child = await Child.findOne({
      _id: childId,
      'parents.userId': parentId
    });
    console.log('Requesting initial invoice child',child);

    if (!child) {
      throw new ApiError(404, 'Child not found or does not belong to you');
    }

    // Check if child already has an invoice
    const existingInvoice = await ParentInvoice.findOne({
      childId: childId,
      parentId: parentId
    });

    if (existingInvoice) {
      throw new ApiError(400, 'Invoice already exists for this child');
    }

    // Get current date for billing period
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    // Calculate billing period (current month)
    const startDate = new Date(currentYear, currentMonth, 1);
    const endDate = new Date(currentYear, currentMonth + 1, 0);

    // Get tuition fee from child or use default
    const tuitionFee = child.tuitionFee || child.monthlyFee || 1000;

    // Prepare line items
    const lineItems = [
      {
        description: `Monthly Tuition - ${child.firstName} ${child.lastName}`,
        quantity: 1,
        rate: tuitionFee,
        amount: tuitionFee,
        category: 'tuition'
      }
    ];

    // Add enrollment fee if applicable (first time)
    const enrollmentFee = child.enrollmentFee || 0;
    if (enrollmentFee > 0) {
      lineItems.push({
        description: 'One-time Enrollment Fee',
        quantity: 1,
        rate: enrollmentFee,
        amount: enrollmentFee,
        category: 'other'
      });
    }

    // Create invoice using billing service
    const invoice = await billingService.createParentInvoice({
      tenantId: child.tenantId._id,
      parentId: parentId,
      childId: childId,
      billingPeriod: {
        startDate,
        endDate
      },
      lineItems,
      dueDate: new Date(currentYear, currentMonth + 1, 5), // Due 5th of next month
      notes: 'Initial invoice for enrollment',
      generatedBy: parentId // Parent requested
    });

    successResponse(res, invoice, 'Invoice generated successfully', 201);
  }

  /**
   * Get children without invoices (for parent)
   */
  async getChildrenWithoutInvoices(req, res) {
    const parentId = req.user._id;

    // Get all parent's children
    const children = await Child.find({
      parentId,
      status: 'active'
    });

    // Get all invoices for this parent
    const invoices = await ParentInvoice.find({
      parentId
    }).select('childId');

    const childrenWithInvoices = new Set(
      invoices.map(inv => inv.childId.toString())
    );

    // Filter children without invoices
    const childrenWithoutInvoices = children.filter(
      child => !childrenWithInvoices.has(child._id.toString())
    );

    successResponse(res, childrenWithoutInvoices);
  }


}

module.exports = new InvoiceController();
