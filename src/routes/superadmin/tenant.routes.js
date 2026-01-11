// routes/superadmin/tenant.routes.js
const express = require('express');
const router = express.Router();
const tenantController = require('../../controllers/superadmin/tenant.controller');

// ===============================
// Tenant CRUD & Management
// ===============================
router.get('/', tenantController.getAllTenants);                // Get all tenants
router.get('/:id', tenantController.getTenantById);            // Get tenant by ID
router.post('/', tenantController.createTenant);               // Create tenant
router.put('/:id', tenantController.updateTenant);             // Update tenant info
router.delete('/:id', tenantController.deleteTenant);          // Delete tenant

// ===============================
// Status, Plan & Pricing
// ===============================
router.patch('/:id/status', tenantController.updateTenantStatus);       // Update operational status
router.patch('/:id/plan', tenantController.updatePlan);                 // Update subscription plan
router.patch('/:id/pricing', tenantController.updatePricing);           // Update pricing model
router.patch('/:id/approval', tenantController.updateApprovalStatus);   // Update approval status

// ===============================
// Statistics
// ===============================
router.get('/:id/statistics', tenantController.getTenantStatistics);   // Get tenant stats

module.exports = router;
