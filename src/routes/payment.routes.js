
// src/routes/payment.routes.js
const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/parent/payment.controller');
const webhookController = require('../controllers/webhook.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const { asyncHandler } = require('../middlewares/asyncHandler');

/**
 * ================================================================
 * WEBHOOK ENDPOINT (Must be BEFORE express.json() middleware)
 * Add this route in app.js BEFORE app.use(express.json())
 * ================================================================
 */
// This should be added separately in app.js:
// app.post('/api/v1/payments/webhook', 
//   express.raw({ type: 'application/json' }),
//   asyncHandler(webhookController.handleStripeWebhook)
// );

/**
 * ================================================================
 * CUSTOMER & PAYMENT METHODS
 * ================================================================
 */

// Create Stripe customer
router.post('/customer',
  authenticate,
  asyncHandler(paymentController.createCustomer)
);

// Setup intent for adding cards
router.post('/setup-intent',
  authenticate,
  asyncHandler(paymentController.createSetupIntent)
);

// Payment methods management
router.post('/payment-methods',
  authenticate,
  asyncHandler(paymentController.addPaymentMethod)
);

router.get('/payment-methods',
  authenticate,
  asyncHandler(paymentController.getPaymentMethods)
);

router.get('/payment-history',
  authenticate,
  asyncHandler(paymentController.getPaymentHistory)
);

router.put('/payment-methods/default',
  authenticate,
  asyncHandler(paymentController.setDefaultPaymentMethod)
);

router.delete('/payment-methods/:paymentMethodId',
  authenticate,
  asyncHandler(paymentController.removePaymentMethod)
);

/**
 * ================================================================
 * PARENT PAYMENTS (Parent → Admin)
 * ================================================================
 */

// Create payment intent for parent invoice
router.post('/parent/payment-intent/:invoiceId',
  authenticate,
//   authorize('parent'),
  asyncHandler(paymentController.createParentPaymentIntent)
);

// Confirm payment
router.post('/parent/confirm-payment',
  authenticate,
//   authorize('parent'),
  asyncHandler(paymentController.confirmParentPayment)
);

/**
 * ================================================================
 * TENANT CONNECT ACCOUNT (Admin receives parent payments)
 * ================================================================
 */

// Create Connect account
router.post('/connect/account',
  authenticate,
//   authorize('admin'),
  asyncHandler(paymentController.createConnectAccount)
);

// Create onboarding link
router.post('/connect/account-link',
  authenticate,
//   authorize('admin'),
  asyncHandler(paymentController.createAccountLink)
);

// Update account status
router.put('/connect/account/status',
  authenticate,
//   authorize('admin'),
  asyncHandler(paymentController.updateAccountStatus)
);

// Get account balance
router.get('/connect/balance',
  authenticate,
//   authorize('admin'),
  asyncHandler(paymentController.getAccountBalance)
);

/**
 * ================================================================
 * TENANT SUBSCRIPTION (Admin → SuperAdmin)
 * ================================================================
 */

// Create subscription (SuperAdmin creates for tenant)
router.post('/subscription',
  authenticate,
//   authorize('superadmin'),
  asyncHandler(paymentController.createTenantSubscription)
);

// Update subscription
router.put('/subscription/:tenantId',
  authenticate,
//   authorize('superadmin'),
  asyncHandler(paymentController.updateTenantSubscription)
);

// Cancel subscription
router.delete('/subscription/:tenantId',
  authenticate,
//   authorize('superadmin', 'admin'),
  asyncHandler(paymentController.cancelTenantSubscription)
);

// Create payment intent for tenant billing (one-time payment)
router.post('/tenant/payment-intent/:billingId',
  authenticate,
//   authorize('admin'),
  asyncHandler(paymentController.createTenantPaymentIntent)
);

/**
 * ================================================================
 * REFUNDS
 * ================================================================
 */

router.post('/refund/:paymentIntentId',
  authenticate,
//   authorize('admin', 'superadmin'),
  asyncHandler(paymentController.processRefund)
);

module.exports = router;
// // routes/payment.routes.js
// const express = require('express');
// const router = express.Router();
// const { authenticate, authorize } = require('../middlewares/auth');
// const parentPaymentController = require('../controllers/parent/stripe/parentPayment.controller');
// const tenantBillingController = require('../controllers/Admin/stripe/tenantBilling.controller');
// const webhookController = require('../controllers/webhook.controller');

// // ============================================================================
// // PARENT PAYMENT ROUTES
// // ============================================================================

// // Create setup intent for adding card (needed for frontend)
// router.post(
//   '/parent/setup-intent',
//   authenticate,
//   authorize('parent'),
//   parentPaymentController.createSetupIntent
// );

// // Add payment method (after card is added via frontend)
// router.post(
//   '/parent/payment-methods',
//   authenticate,
//   authorize('parent'),
//   parentPaymentController.addPaymentMethod
// );

// // Get all payment methods
// router.get(
//   '/parent/payment-methods',
//   authenticate,
//   authorize('parent'),
//   parentPaymentController.getPaymentMethods
// );

// // Remove payment method
// router.delete(
//   '/parent/payment-methods/:paymentMethodId',
//   authenticate,
//   authorize('parent'),
//   parentPaymentController.removePaymentMethod
// );

// // Pay an invoice
// router.post(
//   '/parent/invoices/:invoiceId/pay',
//   authenticate,
//   authorize('parent'),
//   parentPaymentController.payInvoice
// );

// // ============================================================================
// // TENANT/ADMIN ROUTES (For receiving parent payments)
// // ============================================================================

// // Step 1: Create connected account
// router.post(
//   '/tenant/connect/create',
//   authenticate,
//   authorize('admin'),
//   tenantBillingController.createConnectedAccount
// );

// // Step 2: Get onboarding link
// router.get(
//   '/tenant/connect/onboarding-link',
//   authenticate,
//   authorize('admin'),
//   tenantBillingController.getOnboardingLink
// );

// // Step 3: Check account status
// router.get(
//   '/tenant/connect/status',
//   authenticate,
//   authorize('admin'),
//   tenantBillingController.checkAccountStatus
// );

// // ============================================================================
// // PLATFORM SUBSCRIPTION ROUTES (Admin pays SuperAdmin)
// // ============================================================================

// // Subscribe to platform
// router.post(
//   '/tenant/subscription/subscribe',
//   authenticate,
//   authorize('admin'),
//   tenantBillingController.subscribeToPlatform
// );

// // Get current subscription
// router.get(
//   '/tenant/subscription',
//   authenticate,
//   authorize('admin'),
//   tenantBillingController.getSubscription
// );

// // Cancel subscription
// router.post(
//   '/tenant/subscription/cancel',
//   authenticate,
//   authorize('admin'),
//   tenantBillingController.cancelSubscription
// );

// // ============================================================================
// // SUPERADMIN ROUTES
// // ============================================================================

// // Generate usage invoice for a tenant
// router.post(
//   '/superadmin/invoices/generate',
//   authenticate,
//   authorize('superadmin'),
//   tenantBillingController.generateInvoice
// );

// // ============================================================================
// // WEBHOOK (NO AUTH - Stripe calls this)
// // ============================================================================
// router.post(
//   '/webhook',
//   express.raw({ type: 'application/json' }),
//   webhookController.handleStripeWebhook
// );

// module.exports = router;

// // ============================================================================
// // 6. UPDATE app.js for webhook route
// // ============================================================================

// // In your app.js, ADD THIS BEFORE other middleware:
// /*
// // Webhook route MUST come before express.json() middleware
// app.use('/api/v1/payment/webhook', 
//   express.raw({ type: 'application/json' }),
//   require('./routes/payment.routes')
// );
// */