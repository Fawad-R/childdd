// routes/admin/policy.routes.js

const express = require('express');
const router = express.Router();
const adminPolicyController = require('../../controllers/admin/policy.controller');
const { authenticate, authorize } = require('../../middlewares/auth');

router.use(authenticate);

// GET  /admin/policies              — all assigned policies + their status
// GET  /admin/policies/pending-count — { hasPending: boolean } used by login gate
// POST /admin/policies/:id/accept   — accept a single policy

router.get('/pending-count', adminPolicyController.getPendingPoliciesCount);
router.get('/', adminPolicyController.getAdminPolicies);
router.post('/:id/accept', adminPolicyController.acceptPolicy);

module.exports = router;