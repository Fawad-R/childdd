// routes/superadmin/platform.routes.js
const express = require('express');
const router = express.Router();
const platformController = require('../../controllers/superadmin/platform.controller');

router.get('/', platformController.getPlatformSettings);

router.patch('/base-pricing', platformController.updateBasePricing);
router.post('/custom-pricing', platformController.addCustomPricing);
router.patch('/subscription-tiers', platformController.updateSubscriptionTiers);
router.patch('/payment-settings', platformController.updatePaymentSettings);

module.exports = router;
