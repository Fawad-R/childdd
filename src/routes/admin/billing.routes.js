

// routes/admin/billing.routes.js
const express = require('express');
const router = express.Router();
const billingController = require('../../controllers/admin/billing.controller');

router.get('/invoices', billingController.getAllInvoices);
router.get('/invoices/:id', billingController.getInvoiceById);
router.post('/invoices', billingController.createInvoice);
router.put('/invoices/:id', billingController.updateInvoice);
router.post('/invoices/:id/send', billingController.sendInvoice);
router.get('/payments', billingController.getAllPayments);
router.post('/payments', billingController.recordPayment);
router.get('/reports', billingController.getBillingReports);

module.exports = router;
