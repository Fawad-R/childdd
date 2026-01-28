// ================================================================
// src/routes/parent/invoice.routes.js - UPDATED
// ================================================================
const express = require('express');
const router = express.Router();
const invoiceController = require('../../controllers/admin/admin.invoices.controller');
const { authenticate, authorize } = require('../../middlewares/auth');
const { asyncHandler } = require('../../middlewares/asyncHandler');

/**
 * All routes require parent authentication
 */
router.use(authenticate);
// , authorize('parent')

/**
 * Get all invoices for parent
 */
// router.get('/', asyncHandler(invoiceController.getInvoices));


// Get modal data (classrooms)
router.get("/modal-data", invoiceController.getInvoiceModalData);

/**
 * Get invoice by ID
 */
router.get('/:invoiceId', asyncHandler(invoiceController.getInvoiceById));

// Get invoice statistics
router.get("/stats", invoiceController.getInvoiceStats);

// Get children by classroom
router.get("/children/:classroomId", invoiceController.getChildrenByClassroom);

// Get all invoices
router.get("/", invoiceController.getAllInvoices);

// Get single invoice
router.get("/:id", invoiceController.getInvoiceById);

// Create new invoice
router.post("/", invoiceController.createInvoice);

// Update invoice
router.put("/:id", invoiceController.updateInvoice);

// Delete invoice
router.delete("/:id", invoiceController.deleteInvoice);

// Mark invoice as paid
router.patch("/:id/mark-paid", invoiceController.markInvoiceAsPaid);




module.exports = router