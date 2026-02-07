// routes/onboarding.routes.js
const express = require('express');
const router = express.Router();
const onboardingController = require('../../controllers/superadmin/onboarding.controller');
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');

// Apply authentication
router.use(authenticate);

// Apply authorization - only superadmin
router.use(authorize('superadmin'));

// Get stats
router.get('/stats', onboardingController.getOnboardingStats);

// Get recent sessions
router.get('/recent', onboardingController.getRecentOnboarding);

// Get all with filters
router.get('/', onboardingController.getAllOnboarding);

// Get single onboarding
router.get('/:id', onboardingController.getOnboardingById);

// Manually complete a step
router.patch('/:id/complete-step', onboardingController.completeStep);

// Assign support
router.patch('/:id/assign', onboardingController.assignSupport);

// Refresh progress
router.post('/:id/refresh', onboardingController.refreshProgress);

module.exports = router;