// ============================================================================
// UPDATED PARENT INVOICE MODEL
// ============================================================================
const { default: mongoose } = require("mongoose");

const parentInvoiceSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },

  parentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  childId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Child',
    required: true
  },

  // ✅ NEW: Direct plan reference
  planId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Plan',
    required: true
  },

  invoiceNumber: {
    type: String,
    required: true,
    unique: true
  },

  billingPeriod: {
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true }
  },

  lineItems: [{
    description: { type: String, required: true },
    quantity: { type: Number, default: 1 },
    rate: { type: Number },
    amount: { type: Number, required: true },
    category: {
      type: String,
      enum: [
        'tuition',
        'meals',
        'activities',
        'supplies',
        'transport',
        'late-fee',
        'other'
      ],
      default: 'tuition'
    }
  }],

  subtotal: {
    type: Number,
    required: true
  },

  tax: {
    rate: { type: Number, default: 0 },
    amount: { type: Number, default: 0 }
  },

  discount: {
    amount: { type: Number, default: 0 },
    reason: String
  },

  total: {
    type: Number,
    required: true
  },

  status: {
    type: String,
    enum: ['draft', 'pending', 'paid', 'overdue', 'cancelled', 'refunded'],
    default: 'pending'
  },

  dueDate: {
    type: Date,
    required: true
  },

  paidAt: Date,

  paidAmount: Number,

  paymentMethod: {
    type: String,
    enum: ['card', 'cash', 'check', 'bank_transfer', 'online']
  },

  stripePaymentIntentId: String,

  notes: String,

  reminders: [{
    sentAt: Date,
    method: {
      type: String,
      enum: ['email', 'sms', 'push', 'app']
    }
  }],

  generatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  sentAt: Date,

  refundedAt: Date,
  refundReason: String

}, {
  timestamps: true
});

// ✅ NEW: Add index for plan-based queries
parentInvoiceSchema.index({ planId: 1, status: 1 });
parentInvoiceSchema.index({ tenantId: 1, planId: 1 });

parentInvoiceSchema.pre('validate', async function (next) {
  if (this.invoiceNumber) return next();

  const year = new Date().getFullYear();

  const lastInvoice = await mongoose.model('ParentInvoice')
    .findOne({ invoiceNumber: new RegExp(`^INV-${year}`) })
    .sort({ createdAt: -1 })
    .select('invoiceNumber');

  let nextNumber = 1;

  if (lastInvoice) {
    const lastSeq = parseInt(lastInvoice.invoiceNumber.split('-').pop(), 10);
    nextNumber = lastSeq + 1;
  }

  this.invoiceNumber = `INV-${year}-${String(nextNumber).padStart(6, '0')}`;
  next();
});

module.exports = mongoose.model('ParentInvoice', parentInvoiceSchema);