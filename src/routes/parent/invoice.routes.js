const express = require('express');
const router = express.Router();
const invoiceController = require('../../controllers/invoice.controller');
const { authenticate, authorize } = require('../../middlewares/auth');
const { asyncHandler } = require('../../middlewares/asyncHandler');

/**
 * All routes require parent authentication
 */
// , authorize('parent')
router.use(authenticate);

/**
 * Get all invoices for parent
 */
router.get('/', asyncHandler(invoiceController.getInvoices));

/**
 * Get invoice statistics
 */
router.get('/stats', asyncHandler(invoiceController.getStats));

/**
 * Get invoice by ID
 */
router.get('/:invoiceId', asyncHandler(invoiceController.getInvoiceById));

module.exports = router;
