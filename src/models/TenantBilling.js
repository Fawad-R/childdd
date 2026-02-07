// models/TenantBilling.js
const { default: mongoose } = require("mongoose");

const tenantBillingSchema = new mongoose.Schema({
  // Which tenant is being billed
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  
  // Billing Period
  billingPeriod: {
    month: { type: Number, required: true }, // 1-12
    year: { type: Number, required: true }
  },
  
  // Invoice Details
  invoiceNumber: {
    type: String,
    required: true,
    unique: true
  },
  
  // Breakdown of charges
  breakdown: {
    staffCount: { type: Number, required: true },
    staffRate: { type: Number, required: true },
    staffTotal: { type: Number, required: true },
    
    childrenCount: { type: Number, required: true },
    childrenRate: { type: Number, required: true },
    childrenTotal: { type: Number, required: true },
    
    adminCount: { type: Number, required: true },
    adminRate: { type: Number, required: true },
    adminTotal: { type: Number, required: true }
  },
  
  // Additional charges
  additionalCharges: [{
    description: String,
    amount: Number
  }],
  
  // Totals
  subtotal: { type: Number, required: true },
  tax: {
    rate: Number,
    amount: Number
  },
  discount: {
    amount: Number,
    reason: String
  },
  total: { type: Number, required: true },
  
  // Payment Status
  status: {
    type: String,
    enum: ['pending', 'paid', 'overdue', 'cancelled'],
    default: 'pending'
  },
  
  // Payment Details
  dueDate: { type: Date, required: true },
  paidAt: Date,
  paidAmount: Number,
  paymentMethod: {
    type: String,
    enum: ['card', 'bank_transfer', 'check', 'other']
  },
  
  // Stripe payment intent ID
  stripePaymentIntentId: String,
  
  // Notes
  notes: String,
  
  // Who generated this invoice
  generatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Auto-generate invoice number before validation
tenantBillingSchema.pre('validate', async function (next) {
  if (!this.invoiceNumber) {
    const count = await mongoose.model('TenantBilling').countDocuments();
    const year = this.billingPeriod.year;
    const month = String(this.billingPeriod.month).padStart(2, '0');
    
    this.invoiceNumber = `TB-${year}${month}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

// Indexes
tenantBillingSchema.index({ tenantId: 1, 'billingPeriod.year': -1, 'billingPeriod.month': -1 });
tenantBillingSchema.index({ status: 1 });
tenantBillingSchema.index({ invoiceNumber: 1 });

module.exports = mongoose.model('TenantBilling', tenantBillingSchema);