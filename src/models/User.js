const mongoose = require('mongoose');

// ============================================================================
// 1. USER MODEL - Unified for all user types
// ============================================================================
const userSchema = new mongoose.Schema({
  // Basic Info
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    select: false
  },
  
  // Role determines access level
  role: {
    type: String,
    enum: ['superadmin', 'admin', 'staff', 'parent'],
    required: true
  },
  
  // Tenant relationship (null for superadmin)
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: function() {
      return this.role !== 'superadmin';
    }
  },
  
  // Profile Information
  profile: {
    firstName: { type: String },
    lastName: { type: String },
    // fullName: { type: String },
    uploadedFile:String,
    phone: String,
    avatar: String,
    address: {
      street: String,
      city: String,
      state: String,
      zipCode: String,
      country: String
    },
    designation: {
    type: String,
  },
  emergencyContact: {
    type: Number,
  },
  },
  
  // Account Status
  status: {
    type: String,
    enum: ['pending', 'active', 'inactive', 'suspended','Active'],
    default: 'pending'
  },
  
  // For Admin users - pending approval by SuperAdmin
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: function() {
      return this.role === 'admin' ? 'pending' : 'approved';
    }
  },
   
  stripe: {
    customerId: String, // Stripe customer ID
    paymentMethods: [{
      id: String,
      // type: String, // 'card', 'bank_account'
       type: { type: String },
      last4: String,
      brand: String,
      isDefault: Boolean
    }]
  },
  isActive: {
    type: Boolean,
    default: true
  },

  phoneNumber: {
    type: String,
  },
  designation: {
    type: String,
  },
  emergencyContact: {
    type: Number,
  },
  
  isVerified: {
    type: Boolean,
    default: false
  },
  
  // Authentication
  lastLogin: Date,
  refreshToken: String,
  passwordResetToken: String,
  passwordResetExpires: Date,
  verificationToken: String,

  // For Parent users - tracks payments they've made for childcare
paymentStats: {
  totalPaid: {
    type: Number,
    default: 0
  },
  lastPaymentDate: Date,
  paymentCount: {
    type: Number,
    default: 0
  }
},

// For Admin users - tracks platform subscription payments
platformPaymentStats: {
  totalPaid: {
    type: Number,
    default: 0
  },
  lastPaymentDate: Date,
  paymentCount: {
    type: Number,
    default: 0
  }
},
  
  // Preferences
  preferences: {
    notifications: {
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true },
      sms: { type: Boolean, default: false }
    },
    language: { type: String, default: 'en' },
    timezone: { type: String, default: 'UTC' }
  },
  
  // Audit
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
userSchema.index({ email: 1 });
userSchema.index({ tenantId: 1, role: 1 });
userSchema.index({ role: 1, status: 1 });
userSchema.index({ role: 1, approvalStatus: 1 }); // For SuperAdmin to filter pending admins

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.profile.firstName} ${this.profile.lastName}`;
});

module.exports = mongoose.model('User', userSchema);
