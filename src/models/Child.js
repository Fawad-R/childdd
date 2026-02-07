// ============================================================================
// 4. CHILD MODEL - Children enrolled in daycare
// ============================================================================
const { default: mongoose } = require("mongoose");

const childSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  profile: {
    firstName: { type: String, required: true },
    lastName: { type: String, 
      
      // required: true,
       default: " " },
    address: { type: String },
    dateOfBirth: { type: Date, required: true },
    gender: {
      type: String,
      enum: ['male', 'female', 'other']
    },
    avatar: String,
    bloodGroup: String,
    allergies: [String],
    medicalConditions: [String],
    specialNeeds: [String]
  },
  enrollment: {
    // enrollmentId: {
    //   type: String,
    //   required: true,
    //   unique: true
    // },
      enrollmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Enrollment',
    required: true
  },
    status: {
      type: String,
      enum: ['pending', 'active', 'inactive', 'graduated', 'withdrawn'],
      default: 'pending'
    },
    enrollmentDate: Date,
    expectedGraduationDate: Date,
    withdrawalDate: Date,
    withdrawalReason: String
  },
  classroom: {
    current: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Classroom'
    },
    history: [{
      classroom: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Classroom'
      },
      startDate: Date,
      endDate: Date
    }]
  },
  parents: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    relationship: {
      type: String,
      // enum: ['mother', 'father', 'guardian', 'other'],
      required: false
    },
    isPrimary: {
      type: Boolean,
      default: false
    },
    emergencyContact: {
      type: Boolean,
      default: true
    }
  }],
  emergencyContacts: [{
    name: { type: String, required: false },
    relationship: String,
    phone: { type: String, required: false },
    email: String,
    address: String,
    priority: Number
  }],
  authorizedPickup: [{
    name: { type: String, required: false },
    relationship: String,
    phone: String,
    idVerified: {
      type: Boolean,
      default: false
    },
    photo: String
  }],
  documents: [{
    type: {
      type: String,
      enum: ['birth_certificate', 'immunization', 'medical', 'photo_id', 'other']
    },
    name: String,
    url: String,
    uploadedAt: Date,
    expiryDate: Date
  }],
  immunization: [{
    vaccineName: String,
    dateGiven: Date,
    nextDueDate: Date,
    notes: String
  }],
  schedulePreferences: {
    daysOfWeek: [String],
    dropoffTime: String,
    pickupTime: String,
    flexibleSchedule: {
      type: Boolean,
      default: false
    }
  },
  // billingInfo: {
  //   plan: String,
  //   monthlyRate: Number,
  //   discount: Number,
  //   billingCycle: {
  //     type: String,
  //     enum: ['weekly', 'monthly', 'yearly'],
  //     default: 'monthly'
  //   }
  // },
  billingInfo: {
  planId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Plan",
  },
  customAmount: Number, // optional override
  discount: Number,
},

    // Billing Information
  tuitionFee: {
    type: Number,
    default: 1000, // Monthly tuition fee
    required: true
  },
  monthlyFee: {
    type: Number,
    default: 1000 // Alias for tuitionFee
  },
  enrollmentFee: {
    type: Number,
    default: 0 // One-time enrollment fee
  },
  billingCycle: {
    type: String,
    enum: ['monthly', 'weekly', 'yearly'],
    default: 'monthly'
  },
  
  // Status
  status: {
    type: String,
    enum: ['active', 'inactive', 'graduated', 'pending'],
    default: 'active'
  },
  
  // Additional Info
  notes: String,
  
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active'
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

childSchema.index({ tenantId: 1 });
childSchema.index({ 'enrollment.enrollmentId': 1 });
childSchema.index({ 'enrollment.status': 1 });
childSchema.index({ 'parents.userId': 1 });

childSchema.virtual('age').get(function() {
  if (!this.profile.dateOfBirth) return null;
  const today = new Date();
  const birthDate = new Date(this.profile.dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
});

childSchema.virtual('fullName').get(function() {
  return `${this.profile.firstName} ${this.profile.lastName}`;
});

module.exports = mongoose.model('Child', childSchema);
