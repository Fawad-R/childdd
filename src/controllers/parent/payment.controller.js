// src/controllers/payment.controller.js
const stripeService = require("../../services/stripe.service");
const ApiError = require("../../utils/ApiError");
const { successResponse } = require("../../utils/responseHandler");
const User = require("../../models/User");
const Payment = require("../../models/Payment");
const ParentInvoice = require("../../models/Billing");
const TenantBilling = require("../../models/TenantBilling");

class PaymentController {
  /**
   * ================================================================
   * CUSTOMER & PAYMENT METHOD MANAGEMENT
   * ================================================================
   */

  /**
   * Create Stripe customer for current user
   */
  async createCustomer(req, res) {
    const customer = await stripeService.createCustomer(req.user._id);
    successResponse(res, customer, "Customer created successfully");
  }

  /**
   * Add payment method
   */
  async addPaymentMethod(req, res) {
    const { paymentMethodId } = req.body;

    if (!paymentMethodId) {
      throw new ApiError(400, "Payment method ID is required");
    }

    const paymentMethod = await stripeService.addPaymentMethod(
      req.user._id,
      paymentMethodId,
    );

    successResponse(res, paymentMethod, "Payment method added successfully");
  }

  /**
   * Get all payment methods for user
   */
  async getPaymentMethods(req, res) {
    const paymentMethods = await stripeService.getPaymentMethods(req.user._id);
    successResponse(res, paymentMethods, "Payment methods retrieved");
  }

  /**
   * Set default payment method
   */
  async setDefaultPaymentMethod(req, res) {
    const { paymentMethodId } = req.body;

    if (!paymentMethodId) {
      throw new ApiError(400, "Payment method ID is required");
    }

    const user = await stripeService.setDefaultPaymentMethod(
      req.user._id,
      paymentMethodId,
    );

    successResponse(res, user, "Default payment method updated");
  }

  /**
   * Remove payment method
   */
  async removePaymentMethod(req, res) {
    const { paymentMethodId } = req.params;

    const user = await stripeService.removePaymentMethod(
      req.user._id,
      paymentMethodId,
    );

    successResponse(res, user, "Payment method removed");
  }

  /**
   * ================================================================
   * PARENT PAYMENTS (Parent → Admin)
   * ================================================================
   */

  /**
   * Create payment intent for parent invoice
   */
  // async createParentPaymentIntent(req, res) {
  //   const { invoiceId } = req.params;
  //   const { paymentMethodId } = req.body;

  //   const paymentIntent = await stripeService.createParentPaymentIntent(
  //     invoiceId,
  //     paymentMethodId,
  //   );

  //   successResponse(
  //     res,
  //     {
  //       clientSecret: paymentIntent.client_secret,
  //       paymentIntentId: paymentIntent.id,
  //     },
  //     "Payment intent created",
  //   );
  // }
  // src/controllers/payment.controller.js

async createParentPaymentIntent(req, res) {
  const { invoiceId } = req.params;
  let { paymentMethodId } = req.body;

  // Find the invoice
  const invoice = await ParentInvoice.findById(invoiceId)
    .populate('parentId');

  if (!invoice) {
    throw new ApiError(404, 'Invoice not found');
  }

  // Verify invoice belongs to the requesting user
  if (invoice.parentId._id.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Access denied');
  }

  // If no payment method provided, use default
  if (!paymentMethodId) {
    const parent = await User.findById(req.user._id);
    console.log('Parent user data:', parent,parent.stripe?.paymentMethods);
    // paymentMethodId = parent.stripe?.defaultPaymentMethod;
    paymentMethodId = parent.stripe?.paymentMethods[0]?.id;

    if (!paymentMethodId) {
      throw new ApiError(400, 'No payment method available. Please add a payment method first.');
    }
  }

  const paymentIntent = await stripeService.createParentPaymentIntent(
    invoiceId,
    paymentMethodId
  );

  successResponse(res, {
    clientSecret: paymentIntent.client_secret,
    paymentIntentId: paymentIntent.id,
  }, 'Payment intent created');
}

  /**
   * Confirm parent payment
   */
  async confirmParentPayment(req, res) {
    const { paymentIntentId } = req.body;

    if (!paymentIntentId) {
      throw new ApiError(400, "Payment intent ID is required");
    }

    const paymentIntent =
      await stripeService.confirmParentPayment(paymentIntentId);

    successResponse(res, paymentIntent, "Payment confirmed");
  }

  /**
   * ================================================================
   * TENANT CONNECT ACCOUNT (Admin Onboarding)
   * ================================================================
   */

  /**
   * Create Connect account for tenant
   */
  async createConnectAccount(req, res) {
    const tenantId = req.user.tenantId;

    if (!tenantId) {
      throw new ApiError(400, "User not associated with a tenant");
    }

    const account = await stripeService.createConnectAccount(tenantId);

    successResponse(res, account, "Connect account created");
  }

  /**
   * Create account link for onboarding
   */
  async createAccountLink(req, res) {
    const tenantId = req.user.tenantId;
    const { returnUrl, refreshUrl } = req.body;

    if (!returnUrl || !refreshUrl) {
      throw new ApiError(400, "Return URL and Refresh URL are required");
    }

    const accountLink = await stripeService.createAccountLink(
      tenantId,
      returnUrl,
      refreshUrl,
    );

    successResponse(res, accountLink, "Account link created");
  }

  /**
   * Update account status
   */
  async updateAccountStatus(req, res) {
    const tenantId = req.user.tenantId;

    const tenant = await stripeService.updateAccountStatus(tenantId);

    successResponse(res, tenant.stripe, "Account status updated");
  }

  /**
   * Get account balance
   */
  async getAccountBalance(req, res) {
    const tenantId = req.user.tenantId;

    const balance = await stripeService.getAccountBalance(tenantId);

    successResponse(res, balance, "Account balance retrieved");
  }

  /**
   * ================================================================
   * TENANT SUBSCRIPTION (Admin → SuperAdmin)
   * ================================================================
   */

  /**
   * Create subscription for tenant
   */
  async createTenantSubscription(req, res) {
    const { tenantId, priceId } = req.body;

    if (!priceId) {
      throw new ApiError(400, "Price ID is required");
    }

    const subscription = await stripeService.createTenantSubscription(
      tenantId,
      priceId,
    );

    successResponse(
      res,
      {
        subscriptionId: subscription.id,
        clientSecret:
          subscription.latest_invoice?.payment_intent?.client_secret,
        status: subscription.status,
      },
      "Subscription created",
    );
  }

  /**
   * Update tenant subscription
   */
  async updateTenantSubscription(req, res) {
    const { tenantId } = req.params;
    const { priceId } = req.body;

    if (!priceId) {
      throw new ApiError(400, "Price ID is required");
    }

    const subscription = await stripeService.updateTenantSubscription(
      tenantId,
      priceId,
    );

    successResponse(res, subscription, "Subscription updated");
  }

  /**
   * Cancel tenant subscription
   */
  async cancelTenantSubscription(req, res) {
    const { tenantId } = req.params;
    const { immediately } = req.body;

    const subscription = await stripeService.cancelTenantSubscription(
      tenantId,
      immediately,
    );

    successResponse(res, subscription, "Subscription cancelled");
  }

  // UPDATED createTenantPaymentIntent method for payment.controller.js
// Replace the existing createTenantPaymentIntent method with this:

/**
 * Create payment intent for tenant billing (with payment method selection)
 */
async createTenantPaymentIntent(req, res) {
  const { billingId } = req.params;
  let { paymentMethodId } = req.body;

  // Find the billing
  const billing = await TenantBilling.findById(billingId)
    // .populate('tenantId');

  if (!billing) {
    throw new ApiError(404, 'Billing not found');
  }
  console.log('Billing found:', billing);
  // Verify billing belongs to the requesting user's tenant
  if (billing.tenantId.toString() !== req.user.tenantId.toString()) {
    throw new ApiError(403, 'Access denied');
  }

  // If billing already paid
  if (billing.status === 'paid') {
    throw new ApiError(400, 'Billing already paid');
  }

  // If no payment method provided, use default
  if (!paymentMethodId) {
    const user = await User.findById(req.user._id);
    paymentMethodId = user.stripe?.paymentMethods[0]?.id;

    if (!paymentMethodId) {
      throw new ApiError(400, 'No payment method available. Please add a payment method first.');
    }
  }

  console.log('Using payment method ID:', paymentMethodId,billingId);

  const paymentIntent = await stripeService.createTenantPaymentIntent(
    billingId,
    paymentMethodId
  );

  successResponse(
    res,
    {
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
    },
    "Payment intent created",
  );
}

  /**
   * ================================================================
   * REFUNDS
   * ================================================================
   */

  /**
   * Process refund
   */
  async processRefund(req, res) {
    const { paymentIntentId } = req.params;
    const { amount, reason } = req.body;

    const refund = await stripeService.processRefund(
      paymentIntentId,
      amount,
      reason,
    );

    successResponse(res, refund, "Refund processed");
  }

  /**
   * ================================================================
   * SETUP INTENT (for saving cards without payment)
   * ================================================================
   */

  /**
   * Create setup intent
   */
  async createSetupIntent(req, res) {
    const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

    const user = await User.findById(req.user._id);

    if (!user?.stripe?.customerId) {
      await stripeService.createCustomer(req.user._id);
      // await user.reload();
    }

    const setupIntent = await stripe.setupIntents.create({
      customer: user.stripe.customerId,
      payment_method_types: ["card"],
      metadata: {
        userId: req.user._id.toString(),
      },
    });

    successResponse(
      res,
      {
        clientSecret: setupIntent.client_secret,
      },
      "Setup intent created",
    );
  }

  // Download Reciept
  async getPaymentHistory(req, res) {
    const { limit = 50, page = 1 } = req.query;

    // Find all invoices for this parent
    const invoices = await ParentInvoice.find({
      parentId: req.user._id,
    }).select("_id");
    console.log('invoices',invoices)
    const invoiceIds = invoices.map((inv) => inv._id);
    console.log('invoices ids',invoiceIds)

    // Find payments for these invoices
    const payments = await Payment.find({
      invoiceId: { $in: invoiceIds },
      invoiceModel: "ParentInvoice",
      status: "completed",
    })
      .sort({ paymentDate: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    console.log('payments',payments)


    const total = await Payment.countDocuments({
      invoiceId: { $in: invoiceIds },
      invoiceModel: "ParentInvoice",
      status: "completed",
    });

    console.log('total',total)


    successResponse(res, {
      payments,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  }

  /**
   * Download receipt
   */

  async downloadReceipt(req, res) {
    const { paymentId } = req.params;

    const payment = await Payment.findById(paymentId).populate("invoiceId");

    if (!payment) {
      throw new ApiError(404, "Payment not found");
    }

    // Verify this payment belongs to the parent
    if (payment.invoiceId.parentId.toString() !== req.user._id.toString()) {
      throw new ApiError(403, "Access denied");
    }

    // If we have a Stripe receipt URL, redirect to it
    if (payment.receiptUrl) {
      return res.redirect(payment.receiptUrl);
    }

    // Otherwise, generate a PDF receipt
    // TODO: Implement PDF generation
    throw new ApiError(404, "Receipt not available");
  }
}

module.exports = new PaymentController();
