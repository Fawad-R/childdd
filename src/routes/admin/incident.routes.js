// src/routes/tenantBilling.routes.js
const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middlewares/auth');
const { asyncHandler } = require('../../middlewares/asyncHandler');
const incidentController = require('../../controllers/admin/incident.controller');

/**
 * ================================================================
 * TENANT BILLING ROUTES (Admin accessing their billing)
 * ================================================================
 */

// Get current billing (current month or pending)
router.get('/',
  authenticate,
//   authorize('admin'),
  asyncHandler(incidentController.getAllIncidents)
);


module.exports = router;