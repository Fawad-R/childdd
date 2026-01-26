// ================================================================
// src/controllers/parent/invoice.controller.js
// ================================================================
const ParentInvoice = require('../models/Billing');
const Payment = require('../models/Payment');
const ApiError = require('../utils/ApiError');
const { successResponse } = require('../utils/responseHandler');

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
      .populate('childId', 'firstName lastName')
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
      .populate('childId', 'firstName lastName')
      .populate('tenantId', 'name');

    if (!invoice) {
      throw new ApiError(404, 'Invoice not found');
    }

    successResponse(res, invoice);
  }
}

module.exports = new InvoiceController();


// // ================================================================
// // src/routes/parent/payment.routes.js
// // ================================================================
// const express = require('express');
// const router = express.Router();
// const paymentController = require('../controllers/parent/payment.controller');
// const { authenticate, authorize } = require('../middlewares/auth');
// const { asyncHandler } = require('../middlewares/asyncHandler');
// // authorize('parent')
// router.use(authenticate, );

// /**
//  * Get payment history
//  */
// router.get('/', asyncHandler(paymentController.getPaymentHistory));

// /**
//  * Download receipt
//  */
// router.get('/:paymentId/receipt', asyncHandler(paymentController.downloadReceipt));

// module.exports = router;
