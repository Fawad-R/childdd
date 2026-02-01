// controllers/webhook.controller.js
// const stripe = require('../config/stripe');
// const dotenv = require('dotenv');
// dotenv.config();
// src/controllers/webhook.controller.js
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const stripeService = require("../services/stripe.service");
const Tenant = require("../models/Tenant");
const logger = require("../utils/logger");

class WebhookController {
  /**
   * Handle Stripe webhooks
   */
  async handleStripeWebhook(req, res) {
    const sig = req.headers["stripe-signature"];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event;

    try {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
      logger.error("Webhook signature verification failed:", err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    try {
      // Handle the event
      switch (event.type) {
        // Payment Intent Events
        case "payment_intent.succeeded":
          logger.info("haha payment_intent.succeeded:", event.data.object);
          await this.handlePaymentIntentSucceeded(event.data.object);
          break;

        case "payment_intent.payment_failed":
          logger.info("haha payment_intent.payment_failed:", event.data.object);

          await this.handlePaymentIntentFailed(event.data.object);
          break;

        // Subscription Events
        case "customer.subscription.created":
        case "customer.subscription.updated":
          logger.info("haha customer.subscription.:", event.data.object);

          await this.handleSubscriptionUpdated(event.data.object);
          break;

        case "customer.subscription.deleted":
          logger.info("haha customer.deleter.:", event.data.object);

          await this.handleSubscriptionDeleted(event.data.object);
          break;

        case "invoice.payment_succeeded":
          logger.info("haha payment_succeeded.:", event.data.object);

          await this.handleInvoicePaymentSucceeded(event.data.object);
          break;

        case "invoice.payment_failed":
                    logger.info("haha invoice.paymentFailed.:", event.data.object);

          await this.handleInvoicePaymentFailed(event.data.object);
          break;

        // Connect Account Events
        case "account.updated":
                    logger.info("haha invoice.paymentUpdated.:", event.data.object);

          await this.handleAccountUpdated(event.data.object);
          break;

        // Payment Method Events
        case "payment_method.attached":
          logger.info("haha Payment method attached:", event.data.object.id);
          break;

        case "payment_method.detached":
          logger.info("haha Payment method detached:", event.data.object.id);
          break;

        // Charge Events (for refunds)
        case "charge.refunded":
          await this.handleChargeRefunded(event.data.object);
          break;

        case "charge.succeeded": {
          const charge = event.data.object;
          const paymentIntent = await stripe.paymentIntents.retrieve(
            charge.payment_intent,
          );
          await this.handlePaymentIntentSucceeded(paymentIntent);
          break;
        }

        default:
          logger.info(`haha Unhandled event type: ${event.type}`);
      }

      res.json({ received: true });
    } catch (error) {
      logger.error("haha Error processing webhook:", error);
      res.status(500).json({ error: "Webhook processing failed" });
    }
  }

  /**
   * Handle successful payment intent
   */
  // async handlePaymentIntentSucceeded(paymentIntent) {
  //   logger.info('Payment succeeded:', paymentIntent.id);

  //   const { type } = paymentIntent.metadata;

  //   if (type === 'parent_payment') {
  //     await stripeService.handleSuccessfulParentPayment(paymentIntent);
  //   } else if (type === 'tenant_payment') {
  //     await stripeService.handleSuccessfulTenantPayment(paymentIntent);
  //   }
  // }
 async handlePaymentIntentSucceeded(paymentIntent) {
  logger.info('✅ payment_intent.succeeded:', paymentIntent.id);
  logger.info('Metadata:', paymentIntent.metadata);

  const type = paymentIntent.metadata?.type;

  if (!type) {
    logger.error('❌ Missing metadata.type', paymentIntent.id);
    return;
  }
    // await stripeService.handleSuccessfulParentPayment(paymentIntent);

  console.log('Handling payment intent of type:', type);
  if (type === 'parent_payment') {
    await stripeService.handleSuccessfulParentPayment(paymentIntent);
  }

  if (type === 'tenant_payment') {
    await stripeService.handleSuccessfulTenantPayment(paymentIntent);
  }
}


  /**
   * Handle failed payment intent
   */
  async handlePaymentIntentFailed(paymentIntent) {
    logger.error("Payment failed:", paymentIntent.id);

    // TODO: Notify user of payment failure
    // Could send email, create notification, etc.
  }

  /**
   * Handle subscription updates
   */
  async handleSubscriptionUpdated(subscription) {
    const { tenantId } = subscription.metadata;

    if (!tenantId) {
      logger.warn("Subscription updated without tenantId:", subscription.id);
      return;
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      logger.error("Tenant not found for subscription:", tenantId);
      return;
    }

    // Update tenant subscription status
    tenant.platformSubscription = {
      ...tenant.platformSubscription,
      stripeSubscriptionId: subscription.id,
      status: subscription.status,
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      trialEnd: subscription.trial_end
        ? new Date(subscription.trial_end * 1000)
        : null,
    };

    // Update tenant status based on subscription
    if (subscription.status === "active") {
      tenant.status = "active";
    } else if (subscription.status === "past_due") {
      tenant.status = "suspended";
    } else if (["canceled", "unpaid"].includes(subscription.status)) {
      tenant.status = "cancelled";
    }

    await tenant.save();
    logger.info("Tenant subscription updated:", tenantId);
  }

  /**
   * Handle subscription deletion
   */
  async handleSubscriptionDeleted(subscription) {
    const { tenantId } = subscription.metadata;

    if (!tenantId) return;

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return;

    tenant.platformSubscription.status = "canceled";
    tenant.status = "suspended";
    await tenant.save();

    logger.info("Tenant subscription deleted:", tenantId);
  }

  /**
   * Handle successful invoice payment
   */
  async handleInvoicePaymentSucceeded(invoice) {
    logger.info("Invoice payment succeeded:", invoice.id);

    // This is typically for subscription renewals
    const subscription = invoice.subscription;
    if (subscription) {
      const sub = await stripe.subscriptions.retrieve(subscription);
      await this.handleSubscriptionUpdated(sub);
    }
  }

  /**
   * Handle failed invoice payment
   */
  async handleInvoicePaymentFailed(invoice) {
    logger.error("Invoice payment failed:", invoice.id);

    // TODO: Notify tenant admin of payment failure
    // Consider suspending access after multiple failures
  }

  /**
   * Handle Connect account updates
   */
  async handleAccountUpdated(account) {
    // Find tenant by account ID
    const tenant = await Tenant.findOne({ "stripe.accountId": account.id });

    if (!tenant) {
      logger.warn("Tenant not found for account:", account.id);
      return;
    }

    // Update account status
    tenant.stripe.chargesEnabled = account.charges_enabled;
    tenant.stripe.payoutsEnabled = account.payouts_enabled;
    tenant.stripe.detailsSubmitted = account.details_submitted;
    tenant.stripe.onboardingCompleted = account.details_submitted;

    if (account.charges_enabled && account.payouts_enabled) {
      tenant.stripe.accountStatus = "active";
    } else if (account.requirements?.disabled_reason) {
      tenant.stripe.accountStatus = "restricted";
    }

    await tenant.save();
    logger.info("Tenant Connect account updated:", tenant._id);
  }

  /**
   * Handle charge refunded
   */
  async handleChargeRefunded(charge) {
    logger.info("Charge refunded:", charge.id);

    // The refund is already handled in stripeService.processRefund
    // This webhook confirms the refund was processed
  }
}

module.exports = new WebhookController();
