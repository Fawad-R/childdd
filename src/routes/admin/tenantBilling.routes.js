// src/routes/tenantBilling.routes.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middlewares/auth');
const { asyncHandler } = require('../../middlewares/asyncHandler');
const tenantBillingController = require('../../controllers/admin/tenantBilling.controller');

/**
 * ================================================================
 * TENANT BILLING ROUTES (Admin accessing their billing)
 * ================================================================
 */

// Get current billing (current month or pending)
router.get('/current',
  authenticate,
//   authorize('admin'),
  asyncHandler(tenantBillingController.getCurrentBilling)
);

// Get billing history
router.get('/history',
  authenticate,
//   authorize('admin'),
  asyncHandler(tenantBillingController.getBillingHistory)
);

// Get specific billing by ID
router.get('/:billingId',
  authenticate,
//   authorize('admin'),
  asyncHandler(tenantBillingController.getBillingById)
);

// Request billing generation (if not auto-generated)
router.post('/generate',
  authenticate,
//   authorize('admin'),
  asyncHandler(tenantBillingController.requestBillingGeneration)
);

/**
 * ================================================================
 * SUPERADMIN ROUTES (for managing all tenant billing)
 * ================================================================
 */

// Generate billing for all tenants
router.post('/superadmin/generate-all',
  authenticate,
//   authorize('superadmin'),
  asyncHandler(tenantBillingController.generateAllTenantBilling)
);

// Generate billing for specific tenant
router.post('/superadmin/generate/:tenantId',
  authenticate,
//   authorize('superadmin'),
  asyncHandler(tenantBillingController.generateTenantBilling)
);

// Get all tenant billings (with filters)
router.get('/superadmin/all',
  authenticate,
//   authorize('superadmin'),
  asyncHandler(tenantBillingController.getAllTenantBillings)
);

module.exports = router;