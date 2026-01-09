
// routes/superadmin/tenant.routes.js
const express = require('express');
const router = express.Router();
const tenantController = require('../../controllers/superadmin/tenant.controller');

router.get('/', tenantController.getAllTenants);
router.get('/:id', tenantController.getTenantById);
router.post('/', tenantController.createTenant);
router.put('/:id', tenantController.updateTenant);
router.delete('/:id', tenantController.deleteTenant);
router.patch('/:id/status', tenantController.updateTenantStatus);
router.patch('/:id/pricing', tenantController.updatePricing);
router.get('/:id/statistics', tenantController.getTenantStatistics);

module.exports = router;