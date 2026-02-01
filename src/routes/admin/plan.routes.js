const express = require('express');
const router = express.Router();
const planController = require('../../controllers/admin/plan.controller');

// Get plan statistics
router.get('/stats', planController.getPlanStats);

// Get all billing plans
router.get('/', planController.getAllPlans);

// Get single billing plan
router.get('/:id', planController.getPlanById);

// Create new billing plan
router.post('/', planController.createPlan);

// Update billing plan
router.put('/:id', planController.updatePlan);

// Delete billing plan
router.delete('/:id', planController.deletePlan);

// Assign plan to child
router.post('/:id/assign', planController.assignPlanToChild);

module.exports = router;