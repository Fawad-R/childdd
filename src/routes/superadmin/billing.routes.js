
// routes/superadmin/billing.routes.js
const express = require('express');
const router = express.Router();
const billingController = require('../../controllers/superadmin/billing.controller');
router.get('/all', billingController.getAllBillings);

router.get('/', billingController.getAllBillings);
router.get('/tenant/:tenantId', billingController.getTenantBillings);
router.post('/generate', billingController.generateBilling);
router.get('/:id', billingController.getBillingById);
router.put('/:id/status', billingController.updateBillingStatus);
router.post('/:id/send', billingController.sendInvoice);

module.exports = router;
