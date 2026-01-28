// ================================================================
// src/routes/parent/invoice.routes.js - UPDATED
// ================================================================
const express = require('express');
const router = express.Router();
const invoiceController = require('../../controllers/invoice.controller');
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
router.get('/', asyncHandler(invoiceController.getInvoices));

/**
 * Get invoice statistics
 */
router.get('/stats', asyncHandler(invoiceController.getStats));

/**
 * Get children without invoices
 */
router.get('/children-without-invoices', asyncHandler(invoiceController.getChildrenWithoutInvoices));

/**
 * Request initial invoice for child
 */
router.post('/request-initial/:childId', asyncHandler(invoiceController.requestInitialInvoice));

/**
 * Get invoice by ID
 */
router.get('/:invoiceId', asyncHandler(invoiceController.getInvoiceById));





module.exports = router