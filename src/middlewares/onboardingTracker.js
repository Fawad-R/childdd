// middlewares/onboardingTracker.js
const OnboardingService = require('../services/onboarding.service');

/**
 * Middleware to auto-update onboarding progress
 * Call this after actions that affect onboarding
 */
const trackOnboarding = async (req, res, next) => {
  // Only track for non-superadmin users
  console.log('tracker >>',req.user)
  if (req.user && req.user.tenantId && req.user.role !== 'superadmin') {
    // Don't wait for this - run async
    OnboardingService.checkAndUpdateProgress(req.user.tenantId)
      .catch(err => console.error('Onboarding tracking error:', err));
  }
  next();
};

module.exports = trackOnboarding;