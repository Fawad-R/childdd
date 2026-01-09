// routes/parent/billing.routes.js
const express = require('express');
const router = express.Router();
const billingController = require('../../controllers/parent/billing.controller');

router.get('/invoices', billingController.getMyInvoices);
router.get('/invoices/:id', billingController.getInvoiceDetails);
router.post('/invoices/:id/pay', billingController.payInvoice);
router.get('/payment-history', billingController.getPaymentHistory);

module.exports = router;