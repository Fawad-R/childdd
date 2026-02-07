// src/services/stripe.service.js
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const ParentInvoice = require('../models/Billing');
const TenantBilling = require('../models/TenantBilling');
const Payment = require('../models/Payment');
const ApiError = require('../utils/ApiError');

class StripeService {
  /**
   * ================================================================
   * CUSTOMER MANAGEMENT
   * ================================================================
   */

  /**
   * Create or retrieve Stripe customer for a user (Parent)
   */
  async createCustomer(userId) {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found');

    // Return existing customer if already created
    if (user.stripe?.customerId) {
      return await stripe.customers.retrieve(user.stripe.customerId);
    }

    // Create new Stripe customer
    const customer = await stripe.customers.create({
      email: user.email,
      name: user.fullName,
      metadata: {
        userId: user._id.toString(),
        tenantId: user.tenantId?.toString() || '',
        role: user.role
      }
    });

    // Save customer ID to user
    user.stripe = {
      customerId: customer.id,
      paymentMethods: []
    };
    await user.save();

    return customer;
  }

  /**
   * Create Stripe Connect account for tenant (Daycare)
   */
  async createConnectAccount(tenantId) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) throw new ApiError(404, 'Tenant not found');

    if (tenant.stripe?.accountId) {
      return await stripe.accounts.retrieve(tenant.stripe.accountId);
    }

    const account = await stripe.accounts.create({
      type: 'standard',
      email: tenant.contact.email,
      metadata: {
        tenantId: tenant._id.toString(),
        tenantName: tenant.name
      }
    });

    tenant.stripe = {
      accountId: account.id,
      accountStatus: 'pending',
      onboardingCompleted: false,
      chargesEnabled: false,
      payoutsEnabled: false,
      detailsSubmitted: false
    };
    await tenant.save();

    return account;
  }

  /**
   * Create account link for Connect onboarding
   */
  async createAccountLink(tenantId, returnUrl, refreshUrl) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant?.stripe?.accountId) {
      throw new ApiError(400, 'Stripe account not created');
    }

    const accountLink = await stripe.accountLinks.create({
      account: tenant.stripe.accountId,
      refresh_url: refreshUrl,
      return_url: returnUrl,
      type: 'account_onboarding'
    });

    return accountLink;
  }

  /**
   * Update tenant Stripe account status
   */
  async updateAccountStatus(tenantId) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant?.stripe?.accountId) return;

    const account = await stripe.accounts.retrieve(tenant.stripe.accountId);

    tenant.stripe.chargesEnabled = account.charges_enabled;
    tenant.stripe.payoutsEnabled = account.payouts_enabled;
    tenant.stripe.detailsSubmitted = account.details_submitted;
    tenant.stripe.onboardingCompleted = account.details_submitted;
    
    if (account.charges_enabled && account.payouts_enabled) {
      tenant.stripe.accountStatus = 'active';
    }

    await tenant.save();
    return tenant;
  }

  /**
   * ================================================================
   * PAYMENT METHODS
   * ================================================================
   */

  /**
   * Add payment method to customer
   */
  async addPaymentMethod(userId, paymentMethodId) {
    const user = await User.findById(userId);
    if (!user?.stripe?.customerId) {
      await this.createCustomer(userId);
      return this.addPaymentMethod(userId, paymentMethodId);
    }

    // Attach payment method to customer
    await stripe.paymentMethods.attach(paymentMethodId, {
      customer: user.stripe.customerId
    });

    // Retrieve payment method details
    const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);

    // Add to user's payment methods
    const pmData = {
      id: paymentMethod.id,
      type: paymentMethod.type,
      last4: paymentMethod.card?.last4 || paymentMethod.bank_account?.last4,
      brand: paymentMethod.card?.brand,
      isDefault: user.stripe.paymentMethods.length === 0
    };

    user.stripe.paymentMethods.push(pmData);
    
    // Set as default if first payment method
    if (pmData.isDefault) {
      await stripe.customers.update(user.stripe.customerId, {
        invoice_settings: {
          default_payment_method: paymentMethodId
        }
      });
    }

    await user.save();
    return paymentMethod;
  }

  /**
   * Set default payment method
   */
  async setDefaultPaymentMethod(userId, paymentMethodId) {
    const user = await User.findById(userId);
    if (!user?.stripe?.customerId) {
      throw new ApiError(400, 'No Stripe customer found');
    }

    // Update Stripe
    await stripe.customers.update(user.stripe.customerId, {
      invoice_settings: {
        default_payment_method: paymentMethodId
      }
    });

    // Update local records
    user.stripe.paymentMethods.forEach(pm => {
      pm.isDefault = pm.id === paymentMethodId;
    });
    await user.save();

    return user;
  }

  /**
   * Remove payment method
   */
  async removePaymentMethod(userId, paymentMethodId) {
    const user = await User.findById(userId);
    if (!user?.stripe?.customerId) {
      throw new ApiError(400, 'No Stripe customer found');
    }

    await stripe.paymentMethods.detach(paymentMethodId);

    user.stripe.paymentMethods = user.stripe.paymentMethods.filter(
      pm => pm.id !== paymentMethodId
    );
    await user.save();

    return user;
  }

  /**
   * ================================================================
   * PARENT → ADMIN PAYMENTS (Parent pays for childcare)
   * ================================================================
   */

  /**
   * Create payment intent for parent invoice
   */
  // async createParentPaymentIntent(invoiceId, paymentMethodId = null) {
  //   const invoice = await ParentInvoice.findById(invoiceId)
  //     .populate('parentId')
  //     .populate('tenantId');

  //   if (!invoice) throw new ApiError(404, 'Invoice not found');
  //   if (invoice.status === 'paid') {
  //     throw new ApiError(400, 'Invoice already paid');
  //   }

  //   const parent = invoice.parentId;
  //   const tenant = invoice.tenantId;

  //   // Ensure parent has Stripe customer
  //   if (!parent.stripe?.customerId) {
  //     await this.createCustomer(parent._id);
  //     await parent.reload();
  //   }

  //   // Ensure tenant has Connect account
  //   if (!tenant.stripe?.accountId || !tenant.stripe.chargesEnabled) {
  //     throw new ApiError(400, 'Tenant payment processing not configured');
  //   }

  //   const paymentIntent = await stripe.paymentIntents.create({
  //     amount: Math.round(invoice.total * 100), // Convert to cents
  //     currency: 'usd',
  //     customer: parent.stripe.customerId,
  //     payment_method: paymentMethodId,
  //     application_fee_amount: 0, // Platform can take a fee here
  //     transfer_data: {
  //       destination: tenant.stripe.accountId
  //     },
  //     metadata: {
  //       invoiceId: invoice._id.toString(),
  //       parentId: parent._id.toString(),
  //       tenantId: tenant._id.toString(),
  //       type: 'parent_payment'
  //     },
  //     description: `Payment for invoice ${invoice.invoiceNumber}`,
  //     automatic_payment_methods: paymentMethodId ? undefined : {
  //       enabled: true,
  //       allow_redirects: 'never'
  //     }
  //   });

  //   // Save payment intent ID to invoice
  //   invoice.stripePaymentIntentId = paymentIntent.id;
  //   await invoice.save();

  //   return paymentIntent;
  // }

async createParentPaymentIntent(invoiceId, paymentMethodId) {
  const invoice = await ParentInvoice.findById(invoiceId)
    .populate('parentId')
    .populate('tenantId');

  if (!invoice) throw new ApiError(404, 'Invoice not found');

  const parent = invoice.parentId;

  if (!parent?.stripe?.customerId) {
    throw new ApiError(400, 'Parent has no Stripe customer');
  }

  // Ensure payment method belongs to customer
  const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);
  if (paymentMethod.customer !== parent.stripe.customerId) {
    await stripe.paymentMethods.attach(paymentMethodId, {
      customer: parent.stripe.customerId,
    });
  }
  console.log('invoice',invoice)

  const intentPayload = {
    amount: Math.round(invoice.total * 100),
    currency: 'usd',
    customer: parent.stripe.customerId,
    payment_method: paymentMethodId,
    confirmation_method: 'automatic',
    confirm: false,
      tenantId: invoice.parentId.tenantId,

    metadata: {
      invoiceId: invoice._id.toString(),
      parentId: parent._id.toString(),
      tenantId: invoice.parentId.tenantId,
      // ?._id?.toString() || 'PLATFORM'
      type: 'parent_payment',
    },
  };
  console.log('intentPayload',intentPayload)
  // 🔹 ONLY add transfer_data if tenant is fully onboarded
  if (
    invoice.tenantId?.stripe?.accountId &&
    invoice.tenantId.stripe.chargesEnabled
  ) {
    intentPayload.transfer_data = {
      destination: invoice.tenantId.stripe.accountId,
    };
  }

  const paymentIntent = await stripe.paymentIntents.create(intentPayload);

  invoice.stripePaymentIntentId = paymentIntent.id;
  await invoice.save();

  return paymentIntent;
}


  /**
   * Confirm parent payment
   */
  async confirmParentPayment(paymentIntentId) {
    const paymentIntent = await stripe.paymentIntents.confirm(paymentIntentId);

    // if (paymentIntent.status === 'succeeded') {
    //   await this.handleSuccessfulParentPayment(paymentIntent);
    // }

    return paymentIntent;
  }

  /**
   * Handle successful parent payment (called by webhook)
   */
  // async handleSuccessfulParentPayment(paymentIntent) {
  //   const { invoiceId, parentId, tenantId } = paymentIntent.metadata;

  //   // Update invoice
  //   const invoice = await ParentInvoice.findById(invoiceId);
  //   if (invoice) {
  //     invoice.status = 'paid';
  //     invoice.paidAt = new Date();
  //     invoice.paidAmount = paymentIntent.amount / 100;
  //     invoice.paymentMethod = 'card';
  //     await invoice.save();
  //   }

  //   // Create payment record
  //   await Payment.create({
  //     tenantId,
  //     paymentType: 'parent_payment',
  //     invoiceId,
  //     invoiceModel: 'ParentInvoice',
  //     payerId: parentId,
  //     amount: paymentIntent.amount / 100,
  //     paymentMethod: 'card',
  //     transactionId: paymentIntent.id,
  //     stripePaymentIntentId: paymentIntent.id,
  //     status: 'completed',
  //     paymentDate: new Date(),
  //     receiptUrl: paymentIntent.charges?.data[0]?.receipt_url
  //   });

  //   return invoice;
  // }

// async handleSuccessfulParentPayment(paymentIntent) {
//   const { invoiceId, parentId, tenantId } = paymentIntent.metadata;
//   console.log('✅ Handling successful parent payment:',paymentIntent);
//   // ✅ 1. Idempotency guard
//   const existing = await Payment.findOne({
//     stripePaymentIntentId: paymentIntent.id,
//   });

//   if (existing) {
//     return existing; // already processed
//   }

//   // ✅ 2. Update invoice
//   const invoice = await ParentInvoice.findById(invoiceId);
//   if (invoice && invoice.status !== 'paid') {
//     invoice.status = 'paid';
//     invoice.paidAt = new Date();
//     invoice.paidAmount = paymentIntent.amount / 100;
//     invoice.paymentMethod = 'card';
//     await invoice.save();
//   }
//   console.log('✅ Handling successful parent payment invoice:',invoice);

//   // ✅ 3. Create payment
//   return await Payment.create({
//     tenantId:invoice.tenantId,
//     paymentType: 'parent_payment',
//     invoiceId,
//     invoiceModel: 'ParentInvoice',
//     payerId: parentId,
//     amount: paymentIntent.amount / 100,
//     paymentMethod: 'card',
//     transactionId: paymentIntent.id,
//     stripePaymentIntentId: paymentIntent.id,
//     status: 'completed',
//     paymentDate: new Date(),
//     receiptUrl: paymentIntent.charges?.data?.[0]?.receipt_url
//   });
// }
async handleSuccessfulParentPayment(paymentIntent) {
  const { invoiceId, parentId, tenantId } = paymentIntent.metadata;
  console.log('✅ Handling successful parent payment:', paymentIntent.id);
  
  // 1. Idempotency guard
  const existing = await Payment.findOne({
    stripePaymentIntentId: paymentIntent.id,
  });

  if (existing) {
    console.log('Payment already processed:', paymentIntent.id);
    return existing;
  }

  // 2. Update ParentInvoice
  const invoice = await ParentInvoice.findById(invoiceId);
  if (invoice && invoice.status !== 'paid') {
    invoice.status = 'paid';
    invoice.paidAt = new Date();
    invoice.paidAmount = paymentIntent.amount / 100;
    invoice.paymentMethod = 'card';
    await invoice.save();
    console.log('✅ Invoice updated:', invoice._id);
  }

  // 3. Update Parent User's payment stats
  const parent = await User.findById(parentId);
  if (parent) {
    if (!parent.paymentStats) {
      parent.paymentStats = {
        totalPaid: 0,
        lastPaymentDate: null,
        paymentCount: 0
      };
    }
    
    parent.paymentStats.totalPaid = (parent.paymentStats.totalPaid || 0) + (paymentIntent.amount / 100);
    parent.paymentStats.lastPaymentDate = new Date();
    parent.paymentStats.paymentCount = (parent.paymentStats.paymentCount || 0) + 1;
    
    await parent.save();
    console.log('✅ Parent stats updated:', parent._id);
  }

  // 4. Update Tenant's revenue tracking
  const tenant = await Tenant.findById(tenantId);
  if (tenant) {
    if (!tenant.revenueStats) {
      tenant.revenueStats = {
        totalRevenue: 0,
        lastPaymentDate: null,
        paymentCount: 0
      };
    }
    
    tenant.revenueStats.totalRevenue = (tenant.revenueStats.totalRevenue || 0) + (paymentIntent.amount / 100);
    tenant.revenueStats.lastPaymentDate = new Date();
    tenant.revenueStats.paymentCount = (tenant.revenueStats.paymentCount || 0) + 1;
    
    await tenant.save();
    console.log('✅ Tenant revenue updated:', tenant._id);
  }

  // 5. Create Payment record
  const payment = await Payment.create({
    tenantId: invoice.tenantId,
    paymentType: 'parent_payment',
    invoiceId,
    invoiceModel: 'ParentInvoice',
    payerId: parentId,
    amount: paymentIntent.amount / 100,
    paymentMethod: 'card',
    transactionId: paymentIntent.id,
    stripePaymentIntentId: paymentIntent.id,
    status: 'completed',
    paymentDate: new Date(),
    receiptUrl: paymentIntent.charges?.data?.[0]?.receipt_url
  });
  
  console.log('✅ Payment record created:', payment._id);
  return payment;
}

  /**
   * ================================================================
   * ADMIN → SUPERADMIN PAYMENTS (Platform subscription)
   * ================================================================
   */

  /**
   * Create subscription for tenant
   */
  async createTenantSubscription(tenantId, priceId) {
    const tenant = await Tenant.findById(tenantId).populate('owner');
    if (!tenant) throw new ApiError(404, 'Tenant not found');

    const admin = tenant.owner;

    // Create customer for admin if needed
    if (!admin.stripe?.customerId) {
      await this.createCustomer(admin._id);
      await admin.reload();
    }

    // Create subscription
    const subscription = await stripe.subscriptions.create({
      customer: admin.stripe.customerId,
      items: [{ price: priceId }],
      payment_behavior: 'default_incomplete',
      payment_settings: {
        save_default_payment_method: 'on_subscription'
      },
      expand: ['latest_invoice.payment_intent'],
      metadata: {
        tenantId: tenant._id.toString(),
        adminId: admin._id.toString()
      }
    });

    // Update tenant with subscription info
    tenant.platformSubscription = {
      stripeSubscriptionId: subscription.id,
      stripePriceId: priceId,
      status: subscription.status,
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      trialEnd: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null
    };

    // Update tenant status if subscription active
    if (subscription.status === 'active') {
      tenant.status = 'active';
    }

    await tenant.save();

    return subscription;
  }

  /**
   * Update subscription
   */
  async updateTenantSubscription(tenantId, newPriceId) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant?.platformSubscription?.stripeSubscriptionId) {
      throw new ApiError(400, 'No active subscription found');
    }

    const subscription = await stripe.subscriptions.retrieve(
      tenant.platformSubscription.stripeSubscriptionId
    );

    const updatedSubscription = await stripe.subscriptions.update(
      subscription.id,
      {
        items: [{
          id: subscription.items.data[0].id,
          price: newPriceId
        }],
        proration_behavior: 'create_prorations'
      }
    );

    tenant.platformSubscription.stripePriceId = newPriceId;
    await tenant.save();

    return updatedSubscription;
  }

  /**
   * Cancel subscription
   */
  async cancelTenantSubscription(tenantId, immediately = false) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant?.platformSubscription?.stripeSubscriptionId) {
      throw new ApiError(400, 'No active subscription found');
    }

    const subscription = immediately
      ? await stripe.subscriptions.cancel(tenant.platformSubscription.stripeSubscriptionId)
      : await stripe.subscriptions.update(
          tenant.platformSubscription.stripeSubscriptionId,
          { cancel_at_period_end: true }
        );

    tenant.platformSubscription.cancelAtPeriodEnd = subscription.cancel_at_period_end;
    tenant.platformSubscription.status = subscription.status;

    if (immediately) {
      tenant.status = 'suspended';
    }

    await tenant.save();

    return subscription;
  }

 // UPDATED createTenantPaymentIntent method for stripe.service.js
// Replace the existing createTenantPaymentIntent method with this:

/**
 * Create payment intent for tenant billing (one-time payment)
 */
async createTenantPaymentIntent(billingId, paymentMethodId) {
  const billing = await TenantBilling.findById(billingId)
    // .populate('tenantId');

  if (!billing) throw new ApiError(404, 'Billing not found');
  if (billing.status === 'paid') {
    throw new ApiError(400, 'Billing already paid');
  }

  const tenant = billing.tenantId;
  console.log('Tenant found:', tenant);
  // Get admin user for this tenant
  const admin = await User.findOne({tenantId:tenant,role:'admin'});
  console.log('admin found:', admin);

  if (!admin) {
    throw new ApiError(404, 'Admin user not found');
  }

  // Ensure admin has Stripe customer
  if (!admin.stripe?.customerId) {
    await this.createCustomer(admin._id);
    await admin.reload();
  }

  // Ensure payment method belongs to customer
  const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);
  if (paymentMethod.customer !== admin.stripe.customerId) {
    await stripe.paymentMethods.attach(paymentMethodId, {
      customer: admin.stripe.customerId,
    });
  }

  const paymentIntent = await stripe.paymentIntents.create({
    amount: Math.round(billing.total * 100),
    currency: 'usd',
    customer: admin.stripe.customerId,
    payment_method: paymentMethodId,
    confirmation_method: 'automatic',
    confirm: false,
    metadata: {
      billingId: billing._id.toString(),
      tenantId: tenant._id.toString(),
      type: 'tenant_payment'
    },
    description: `Payment for invoice ${billing.invoiceNumber}`,
  });

  billing.stripePaymentIntentId = paymentIntent.id;
  await billing.save();

  return paymentIntent;
}
  /**
   * Handle successful tenant payment
   */
  // async handleSuccessfulTenantPayment(paymentIntent) {
  //   const { billingId, tenantId } = paymentIntent.metadata;

  //   const billing = await TenantBilling.findById(billingId);
  //   if (billing) {
  //     billing.status = 'paid';
  //     billing.paidAt = new Date();
  //     billing.paidAmount = paymentIntent.amount / 100;
  //     billing.paymentMethod = 'card';
  //     await billing.save();
  //   }

  //   await Payment.create({
  //     tenantId,
  //     paymentType: 'tenant_payment',
  //     invoiceId: billingId,
  //     invoiceModel: 'TenantBilling',
  //     amount: paymentIntent.amount / 100,
  //     paymentMethod: 'card',
  //     transactionId: paymentIntent.id,
  //     stripePaymentIntentId: paymentIntent.id,
  //     status: 'completed',
  //     paymentDate: new Date(),
  //     // receiptUrl: paymentIntent.charges?.data[0]?.receipt_url
  //     receiptUrl:
  // paymentIntent.latest_charge
  //   ? (await stripe.charges.retrieve(paymentIntent.latest_charge)).receipt_url
  //   : null
  //   });

  //   return billing;
  // }

// async handleSuccessfulTenantPayment(paymentIntent) {
//     const { billingId, tenantId } = paymentIntent.metadata;

//     // ✅ 1. Idempotency guard
//     const existing = await Payment.findOne({
//       stripePaymentIntentId: paymentIntent.id,
//     });

//     if (existing) {
//       return existing; // already processed
//     }

//     // ✅ 2. Update TenantBilling
//     const billing = await TenantBilling.findById(billingId);
//     if (billing && billing.status !== 'paid') {
//       billing.status = 'paid';
//       billing.paidAt = new Date();
//       billing.paidAmount = paymentIntent.amount / 100;
//       billing.paymentMethod = 'card';
//       await billing.save();
//     }

//     // ✅ 3. Update Tenant schema (THIS WAS MISSING!)
//     const tenant = await Tenant.findById(tenantId);
//     if (tenant) {
//       // Update tenant's subscription status if needed
//       if (tenant.platformSubscription) {
//         tenant.platformSubscription.lastPaymentDate = new Date();
//         tenant.platformSubscription.lastPaymentAmount = paymentIntent.amount / 100;
//       }
      
//       // If tenant was suspended due to non-payment, reactivate
//       if (tenant.status === 'suspended') {
//         tenant.status = 'active';
//       }
      
//       await tenant.save();
//     }

//     // ✅ 4. Create payment record
//     const payment = await Payment.create({
//       tenantId,
//       paymentType: 'tenant_payment',
//       invoiceId: billingId,
//       invoiceModel: 'TenantBilling',
//       amount: paymentIntent.amount / 100,
//       paymentMethod: 'card',
//       transactionId: paymentIntent.id,
//       stripePaymentIntentId: paymentIntent.id,
//       status: 'completed',
//       paymentDate: new Date(),
//       receiptUrl:
//         paymentIntent.latest_charge
//           ? (await stripe.charges.retrieve(paymentIntent.latest_charge)).receipt_url
//           : null
//     });

//     return payment;
//   }
async handleSuccessfulTenantPayment(paymentIntent) {
  const { billingId, tenantId } = paymentIntent.metadata;
  console.log('✅ Handling successful tenant payment:', paymentIntent.id);

  // 1. Idempotency guard
  const existing = await Payment.findOne({
    stripePaymentIntentId: paymentIntent.id,
  });

  if (existing) {
    console.log('Payment already processed:', paymentIntent.id);
    return existing;
  }
  console.log('billingId',billingId)
  // 2. Update TenantBilling
  const billing = await TenantBilling.findById(billingId);
  console.log('billingId billing',billing)

  // const billing = await TenantBilling.find(tenantId);
  if (billing && billing.status !== 'paid') {
    billing.status = 'paid';
    billing.paidAt = new Date();
    billing.paidAmount = paymentIntent.amount / 100;
    billing.paymentMethod = 'card';
    await billing.save();
    console.log('✅ TenantBilling updated:', billing._id);
  }

  // 3. Update Tenant schema
  const tenant = await Tenant.findById(tenantId);
  if (tenant) {
    if (!tenant.platformSubscription) {
      tenant.platformSubscription = {};
    }
    
    tenant.platformSubscription.lastPaymentDate = new Date();
    tenant.platformSubscription.lastPaymentAmount = paymentIntent.amount / 100;
    tenant.platformSubscription.status = 'active';
    
    if (tenant.status === 'suspended' || tenant.status === 'past_due') {
      tenant.status = 'active';
      console.log('✅ Tenant reactivated');
    }
    
    if (!tenant.platformPaymentStats) {
      tenant.platformPaymentStats = {
        totalPaid: 0,
        lastPaymentDate: null,
        paymentCount: 0
      };
    }
    
    tenant.platformPaymentStats.totalPaid = (tenant.platformPaymentStats.totalPaid || 0) + (paymentIntent.amount / 100);
    tenant.platformPaymentStats.lastPaymentDate = new Date();
    tenant.platformPaymentStats.paymentCount = (tenant.platformPaymentStats.paymentCount || 0) + 1;
    
    await tenant.save();
    console.log('✅ Tenant updated:', tenant._id);
  }

  // 4. Update Admin User
  const admin = await User.findOne({ tenantId: tenantId, role: 'admin' });
  if (admin) {
    if (!admin.platformPaymentStats) {
      admin.platformPaymentStats = {
        totalPaid: 0,
        lastPaymentDate: null,
        paymentCount: 0
      };
    }
    
    admin.platformPaymentStats.totalPaid = (admin.platformPaymentStats.totalPaid || 0) + (paymentIntent.amount / 100);
    admin.platformPaymentStats.lastPaymentDate = new Date();
    admin.platformPaymentStats.paymentCount = (admin.platformPaymentStats.paymentCount || 0) + 1;
    
    await admin.save();
    console.log('✅ Admin stats updated:', admin._id);
  }

  // 5. Create Payment record
  const payment = await Payment.create({
    tenantId,
    paymentType: 'tenant_payment',
    invoiceId: billingId,
    invoiceModel: 'TenantBilling',
    amount: paymentIntent.amount / 100,
    paymentMethod: 'card',
    transactionId: paymentIntent.id,
    stripePaymentIntentId: paymentIntent.id,
    status: 'completed',
    paymentDate: new Date(),
    receiptUrl:
      paymentIntent.latest_charge
        ? (await stripe.charges.retrieve(paymentIntent.latest_charge)).receipt_url
        : null
  });
  
  console.log('✅ Payment record created:', payment._id);
  return payment;
}

  /**
   * ================================================================
   * REFUNDS
   * ================================================================
   */

  /**
   * Process refund
   */
  async processRefund(paymentIntentId, amount = null, reason = '') {
    const refund = await stripe.refunds.create({
      payment_intent: paymentIntentId,
      amount: amount ? Math.round(amount * 100) : undefined,
      reason: reason || undefined
    });

    // Find and update related payment
    const payment = await Payment.findOne({ stripePaymentIntentId: paymentIntentId });
    if (payment) {
      payment.status = 'refunded';
      await payment.save();

      // Update invoice
      const InvoiceModel = payment.invoiceModel === 'ParentInvoice' 
        ? ParentInvoice 
        : TenantBilling;
      
      const invoice = await InvoiceModel.findById(payment.invoiceId);
      if (invoice) {
        invoice.status = 'refunded';
        invoice.refundedAt = new Date();
        invoice.refundReason = reason;
        await invoice.save();
      }
    }

    return refund;
  }

  /**
   * ================================================================
   * UTILITY METHODS
   * ================================================================
   */

  /**
   * Get customer payment methods
   */
  async getPaymentMethods(userId) {
    const user = await User.findById(userId);
    if (!user?.stripe?.customerId) {
      return [];
    }

    const paymentMethods = await stripe.paymentMethods.list({
      customer: user.stripe.customerId,
      type: 'card'
    });

    return paymentMethods.data;
  }

  /**
   * Get account balance
   */
  async getAccountBalance(tenantId) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant?.stripe?.accountId) {
      throw new ApiError(400, 'No Stripe account found');
    }

    const balance = await stripe.balance.retrieve({
      stripeAccount: tenant.stripe.accountId
    });

    return balance;
  }
}

module.exports = new StripeService();