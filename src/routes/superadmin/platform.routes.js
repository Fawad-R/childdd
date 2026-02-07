const express = require('express');
const router = express.Router();
const platformController = require('../../controllers/superadmin/platform.controller');

// Get all platform settings
router.get('/', platformController.getPlatformSettings);

// Update base pricing
router.patch('/base-pricing', platformController.updateBasePricing);

// Custom pricing CRUD
router.post('/custom-pricing', platformController.addCustomPricing);
router.patch('/custom-pricing/:id', platformController.updateCustomPricing);
router.delete('/custom-pricing/:id', platformController.deleteCustomPricing);

// Update subscription tiers
router.patch('/subscription-tiers', platformController.updateSubscriptionTiers);

// Update payment settings
router.patch('/payment-settings', platformController.updatePaymentSettings);

module.exports = router;