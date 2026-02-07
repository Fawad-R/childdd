// routes/compliance.routes.js
const express = require('express');
const router = express.Router();
const complianceController = require('../../controllers/superadmin/compliance.controller');
const {  authorize } = require('../../middlewares/roleCheck');
const {  authenticate } = require('../../middlewares/auth');

router.use(authorize("superadmin"));

// Only super admin can access these
router.get('/stats', 
  authenticate, 
//   authorize(['superadmin']), 
  complianceController.getComplianceStats
);

router.get('/tenants', 
  authenticate, 
//   authorize(['superadmin']), 
  complianceController.getTenantCompliance
);

router.get('/audit-logs', 
  authenticate, 
//   authorize(['superadmin']), 
  complianceController.getRecentAuditLogs
);

module.exports = router;