// routes/admin/feature.routes.js
const express = require('express');
const router = express.Router();
const featureController = require('../../controllers/superadmin/feature.controller');

// Feature CRUD
router.get('/', featureController.getFeatures);
router.get('/:id', featureController.getFeatureById);
router.post('/', featureController.createFeature);
router.put('/:id', featureController.updateFeature);
router.patch('/:id/toggle', featureController.toggleFeature);
router.delete('/:id', featureController.deleteFeature);

// Tenant feature management
router.get('/tenant/:tenantId', featureController.getTenantFeatures);
router.post('/tenant/:tenantId/feature/:featureId', featureController.assignFeatureToTenant);
router.post('/bulk-assign', featureController.bulkAssignFeatures);

module.exports = router;