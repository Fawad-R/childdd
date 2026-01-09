// ============================================================================
// 13. PAYMENT MODEL

const { default: mongoose } = require("mongoose");

// ============================================================================
const paymentSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  paymentType: {
    type: String,
    enum: ['parent_payment', 'tenant_payment'],
    required: true
  },
  invoiceId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'invoiceModel'
  },
  invoiceModel: {
    type: String,
    required: true,
    enum: ['ParentInvoice', 'TenantBilling']
  },
  payerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  amount: {
    type: Number,
    required: true
  },
  paymentMethod: {
    type: String,
    enum: ['card', 'cash', 'check', 'bank_transfer', 'online'],
    required: true
  },
  transactionId: String,
  stripePaymentIntentId: String,
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'pending'
  },
  paymentDate: {
    type: Date,
    default: Date.now
  },
  receiptUrl: String,
  notes: String,
  processedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

paymentSchema.index({ tenantId: 1, paymentDate: -1 });
paymentSchema.index({ invoiceId: 1 });
paymentSchema.index({ status: 1 });

module.exports = mongoose.model('Payment', paymentSchema);
