// routes/superadmin/invoice.routes.js
const express = require('express');
const router = express.Router();
const invoiceController = require('../../controllers/superadmin/invoice.controller');
const { protect, restrictTo } = require('../../middlewares/auth');
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');

// router.use(protect, restrictTo('superadmin'));
router.use(authenticate);
router.use(authorize('superadmin'));

router.get('/', invoiceController.getAllInvoices);
router.get('/tenant/:tenantId', invoiceController.getTenantInvoices);
router.post('/generate/:tenantId', invoiceController.generateInvoice);
router.post('/:invoiceId/mark-paid', invoiceController.markInvoiceAsPaid);
router.get('/:invoiceId/pdf', invoiceController.downloadInvoicePDF);
router.post('/:invoiceId/cancel', invoiceController.cancelInvoice);

module.exports = router;