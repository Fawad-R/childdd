// models/PlatformSettings.js
const mongoose = require('mongoose');

const platformSettingsSchema = new mongoose.Schema({
  basePricing: {
    pricePerStaff: { type: Number, default: 50 },
    pricePerChild: { type: Number, default: 20 },
    pricePerAdmin: { type: Number, default: 75 }
  },
  customPricingOptions: [
    {
      name: { type: String, required: true },
      pricePerStaff: Number,
      pricePerChild: Number,
      pricePerAdmin: Number,
      applicableTo: { type: String } // tenantId or category
    }
  ],
  subscriptionTiers: [
    {
      name: { type: String, required: true },
      price: { type: Number, required: true },
      maxChildren: { type: Number, default: 0 },
      maxStaff: { type: Number, default: 0 },
      features: [String]
    }
  ],
  paymentSettings: {
    billingCycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
    gracePeriodDays: { type: Number, default: 7 },
    acceptedPaymentMethods: [{ type: String, enum: ['Credit/Debit Card','Bank Transfer','PayPal','Stripe'] }]
  }
}, { timestamps: true });

module.exports = mongoose.model('PlatformSettings', platformSettingsSchema);