// models/Invoice.js
const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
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
  lineItems: [
    {
      description: String,
      quantity: Number,
      unitPrice: Number,
      amount: Number
    }
  ],
  subtotal: { type: Number, required: true },
  tax: { type: Number, default: 0 },
  total: { type: Number, required: true },
  
  status: {
    type: String,
    enum: ['draft', 'pending', 'paid', 'overdue', 'cancelled'],
    default: 'pending'
  },
  
  dueDate: { type: Date, required: true },
  issuedDate: { type: Date, default: Date.now },
  
  payment: {
    method: {
      type: String,
      enum: ['stripe', 'manual', 'bank_transfer', 'credit_card'],
    },
    paidAt: Date,
    paidAmount: Number,
    transactionId: String,
    notes: String
  },
  
  notes: String,
  pdfUrl: String,
  
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, { timestamps: true });

// Generate invoice number
invoiceSchema.pre('validate', async function (next) {
  if (!this.invoiceNumber) {
    const count = await mongoose.model('Invoice').countDocuments();

    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');

    this.invoiceNumber = `INV-${year}${month}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});


module.exports = mongoose.model('Invoice', invoiceSchema);