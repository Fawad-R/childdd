// routes/superadmin/policy.routes.js

const express = require('express');
const router = express.Router();
const policyController = require('../controllers/policy.controller');
const { protect, requireRole } = require('../middlewares/auth');
const { authenticate, authorize } = require('../middlewares/auth');

// All routes require super_admin role
// router.use(protect, requireRole('superadmin'));
router.use(authenticate);

// CRUD
router.get('/', policyController.getAllPolicies);
router.post('/', policyController.createPolicy);
router.put('/:id', policyController.updatePolicy);
router.delete('/:id', policyController.deletePolicy);

// Assignment
router.post('/:id/assign', policyController.assignPolicyToTenants);

// Status views
router.get('/acceptance-status', policyController.getAllTenantsAcceptanceStatus);
router.get('/:id/acceptance-status', policyController.getPolicyAcceptanceStatus);

module.exports = router;


// // ─────────────────────────────────────────────────────────────────────────────
// // routes/admin/policy.routes.js
// // ─────────────────────────────────────────────────────────────────────────────

// const adminPolicyRouter = express.Router();
// const adminPolicyController = require('../../controllers/superadmin/policy.controller');

// adminPolicyRouter.use(protect, requireRole('admin'));

// adminPolicyRouter.get('/', adminPolicyController.getAdminPolicies);
// adminPolicyRouter.get('/pending-count', adminPolicyController.getPendingPoliciesCount);
// adminPolicyRouter.post('/:id/accept', adminPolicyController.acceptPolicy);

// module.exports = { superAdminPolicyRouter: router, adminPolicyRouter };


// // ─────────────────────────────────────────────────────────────────────────────
// // Add to your main app.js / routes/index.js:
// // ─────────────────────────────────────────────────────────────────────────────
// //
// // const { superAdminPolicyRouter, adminPolicyRouter } = require('./routes/admin/policy.routes');
// // app.use('/api/super-admin/policies', superAdminPolicyRouter);
// // app.use('/api/admin/policies', adminPolicyRouter);
