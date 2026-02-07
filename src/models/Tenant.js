// ============================================================================
// 2. TENANT MODEL - Represents Daycare Organizations
// This is what SuperAdmin manages

const { default: mongoose } = require("mongoose");

// ============================================================================
const tenantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    subdomain: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
    },

    stripe: {
      accountId: String, // Stripe Connect account ID
      accountStatus: {
        type: String,
        enum: ["pending", "active", "restricted", "disabled"],
        default: "pending",
      },
      onboardingCompleted: { type: Boolean, default: false },
      chargesEnabled: { type: Boolean, default: false },
      payoutsEnabled: { type: Boolean, default: false },
      detailsSubmitted: { type: Boolean, default: false },
    },

    platformSubscription: {
      stripeSubscriptionId: String,
      stripePriceId: String,
      status: {
        type: String,
        enum: ["active", "past_due", "canceled", "incomplete", "trialing"],
        default: "trialing",
      },
      currentPeriodStart: Date,
      currentPeriodEnd: Date,
      cancelAtPeriodEnd: Boolean,
      trialEnd: Date,
      lastPaymentDate: Date,
      lastPaymentAmount: Number,
    },
    // New top-level fields:
    revenueStats: {
      totalRevenue: {
        type: Number,
        default: 0,
      },
      lastPaymentDate: Date,
      paymentCount: {
        type: Number,
        default: 0,
      },
    },

    platformPaymentStats: {
      totalPaid: {
        type: Number,
        default: 0,
      },
      lastPaymentDate: Date,
      paymentCount: {
        type: Number,
        default: 0,
      },
    },
    // Location
    location: {
      address: String,
      city: String,
      state: String,
      zipCode: String,
      country: String,
      coordinates: {
        lat: Number,
        lng: Number,
      },
    },

    // Contact Information
    contact: {
      email: {
        type: String,
        required: true,
      },
      phone: {
        type: String,
        required: true,
      },
      website: String,
    },

    // Approval Status (for Daycare Approval)
    approvalStatus: {
      type: String,
      enum: ["pending", "approved", "rejected", "under_review"],
      default: "pending",
    },

    // Operational Status
    status: {
      type: String,
      enum: ["active", "inactive", "suspended", "cancelled"],
      default: "inactive", // Becomes active after approval
    },

    // Subscription Plan
    plan: {
      type: String,
      enum: ["free", "basic", "pro", "enterprise"],
      default: "basic",
    },

    // Expected Capacity (from Daycare Approval form)
    capacity: {
      expectedStaff: {
        type: Number,
        required: true,
        default: 0,
      },
      expectedChildren: {
        type: Number,
        required: true,
        default: 0,
      },
      expectedAdmins: {
        type: Number,
        default: 1,
      },
    },

    // Current Counts (actual usage)
    currentCounts: {
      staff: { type: Number, default: 0 },
      children: { type: Number, default: 0 },
      admins: { type: Number, default: 0 },
    },

    // Pricing Model (Set by SuperAdmin)
    pricing: {
      pricePerStaff: { type: Number, default: 50 },
      pricePerChild: { type: Number, default: 20 },
      pricePerAdmin: { type: Number, default: 75 },
      currency: { type: String, default: "USD" },
    },

    // Billing Settings
    // billing: {
    //   billingCycle: {
    //     type: String,
    //     enum: ["monthly", "yearly"],
    //     default: "monthly",
    //   },
    //   nextBillingDate: Date,
    //   lastBillingDate: Date,
    //   paymentMethod: String,
    //   // Stripe customer ID for payment processing
    //   stripeCustomerId: String,
    //   stripeSubscriptionId: String,
    // },
      
  billing: {
    billingCycle: {
      type: String,
      enum: ['monthly', 'yearly'],
      default: 'monthly',
    },
    nextBillingDate: Date,
    lastBillingDate: Date,
    paymentMethod: {
      type: String,
      enum: ['stripe', 'manual'],
      default: 'stripe'
    },
    stripeCustomerId: String,
    stripeSubscriptionId: String,
    // New fields for manual billing
    preferredPaymentMethod: {
      type: String,
      enum: ['Credit/Debit Card', 'Bank Transfer', 'PayPal', 'Stripe'],
    },
    autoGenerateInvoice: { type: Boolean, default: true },
  },

  // Revenue tracking (only paid invoices)
  revenueStats: {
    totalRevenue: {
      type: Number,
      default: 0,
    },
    lastPaymentDate: Date,
    paymentCount: {
      type: Number,
      default: 0,
    },
  },

  // Platform subscription payments (separate from revenue)
  platformPaymentStats: {
    totalPaid: {
      type: Number,
      default: 0,
    },
    lastPaymentDate: Date,
    paymentCount: {
      type: Number,
      default: 0,
    },
    // Track pending amount
    pendingAmount: {
      type: Number,
      default: 0,
    }
  },

    // Features enabled for this tenant
    features: [
      {
        name: String,
        enabled: { type: Boolean, default: true },
        limit: Number,
      },
    ],

    // Settings & Limits
    // settings: {
    //   maxStorage: { type: Number, default: 1024 }, // MB
    //   allowedFileTypes: [String],
    //   timezone: { type: String, default: "UTC" },
    // },
    // Add to Tenant schema
    settings: {
      encryption: { type: Boolean, default: true },
      accessControl: { type: Boolean, default: true },
      automaticBackup: { type: Boolean, default: false },
      parentalConsentRequired: { type: Boolean, default: true },
      dataMinimization: { type: Boolean, default: true },
      maxStorage: { type: Number, default: 1024 }, // MB
      allowedFileTypes: [String],
      timezone: { type: String, default: "UTC" },
    },
    // privacyPolicyUrl: String.fromCharCode,
    privacyPolicyUrl: { type: String },

    // Branding
    branding: {
      logo: String,
      primaryColor: String,
      secondaryColor: String,
    },

    // Owner (Primary Admin)
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    // Approval Information
    approvedAt: Date,
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    rejectionReason: String,

    // Activity Tracking
    lastActivity: Date,

    // Documents submitted during approval
    documents: [
      {
        type: {
          type: String,
          enum: ["license", "insurance", "certification", "other"],
        },
        name: String,
        url: String,
        uploadedAt: Date,
      },
    ],
  },
  {
    timestamps: true, // createdAt = joinedDate
  },
);

// Indexes
tenantSchema.index({ subdomain: 1 });
tenantSchema.index({ approvalStatus: 1 });
tenantSchema.index({ status: 1 });
tenantSchema.index({ "contact.email": 1 });

// Virtual for monthly bill calculation
tenantSchema.virtual("monthlyBill").get(function () {
  const staffCost = this.currentCounts.staff * this.pricing.pricePerStaff;
  const childCost = this.currentCounts.children * this.pricing.pricePerChild;
  const adminCost = this.currentCounts.admins * this.pricing.pricePerAdmin;
  return staffCost + childCost + adminCost;
});

module.exports = mongoose.model("Tenant", tenantSchema);
