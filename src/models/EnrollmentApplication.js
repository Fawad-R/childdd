// ============================================================================
// ENROLLMENT APPLICATION MODEL - Enhanced Version
// ============================================================================
const { default: mongoose } = require("mongoose");

const enrollmentSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  applicationNumber: {
    type: String,
    default: () => `ENR-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  },
  childId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Child",
    required: true
  },
  
  // Track completion of each section
  completionStatus: {
    generalInfo: { 
      completed: { type: Boolean, default: false },
      completedAt: Date 
    },
    addressInfo: { 
      completed: { type: Boolean, default: false },
      completedAt: Date 
    },
    healthInfo: { 
      completed: { type: Boolean, default: false },
      completedAt: Date 
    },
    agreements: { 
      completed: { type: Boolean, default: false },
      completedAt: Date 
    },
    signature: { 
      completed: { type: Boolean, default: false },
      completedAt: Date,
      signatureUrl: String
    }
  },

  // Form Data
  generalInfo: {
    firstName: String,
    lastName: String,
    dateOfBirth: Date,
    gender: String,
    nickname: String
  },
  
  addressInfo: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: { type: String, default: 'USA' }
  },
  
  healthInfo: {
    allergies: [String],
    medicalConditions: [String],
    specialNeeds: String,
    medications: [{
      name: String,
      dosage: String,
      frequency: String
    }],
    pediatrician: {
      name: String,
      phone: String,
      clinic: String
    }
  },

  parentInfo: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    firstName: String,
    lastName: String,
    email: String,
    phone: String,
    relationship: {
      type: String,
      enum: ['mother', 'father', 'guardian', 'other']
    },
    isPrimary: Boolean
  }],

  emergencyContacts: [{
    name: String,
    phone: String,
    relationship: String,
    priority: Number
  }],

  authorizedPickup: [{
    name: String,
    relationship: String,
    phone: String,
    idVerified: Boolean
  }],

  preferredStartDate: Date,
  preferredClassroom: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Classroom'
  },
  
  schedule: {
    fullTime: Boolean,
    partTime: Boolean,
    daysPerWeek: Number,
    preferredDays: [String],
    dropoffTime: String,
    pickupTime: String
  },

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

  agreements: {
    termsAccepted: Boolean,
    privacyAccepted: Boolean,
    photoConsentAccepted: Boolean,
    acceptedAt: Date
  },

  signature: {
    signatureData: String, // Base64 encoded signature
    signedBy: String,
    signedAt: Date,
    ipAddress: String
  },

  status: {
    type: String,
    enum: ['draft', 'in-progress', 'submitted', 'under-review', 'approved', 'rejected', 'waitlisted'],
    default: 'draft'
  },
  
  overallProgress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },

  reviewNotes: String,
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  reviewedAt: Date,
  
  submittedAt: Date,
  
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Calculate overall progress
enrollmentSchema.methods.calculateProgress = function() {
  const sections = Object.values(this.completionStatus);
  const completed = sections.filter(s => s.completed).length;
  this.overallProgress = Math.round((completed / sections.length) * 100);
  return this.overallProgress;
};

// Update status based on completion
enrollmentSchema.methods.updateStatus = function() {
  const allCompleted = Object.values(this.completionStatus).every(s => s.completed);
  
  if (allCompleted && this.status === 'draft') {
    this.status = 'submitted';
    this.submittedAt = new Date();
  } else if (!allCompleted && this.status === 'draft') {
    this.status = 'in-progress';
  }
};

// Indexes
enrollmentSchema.index({ tenantId: 1, status: 1 });
enrollmentSchema.index({ childId: 1 });
enrollmentSchema.index({ applicationNumber: 1 });
enrollmentSchema.index({ 'parentInfo.userId': 1 });

module.exports = mongoose.model('Enrollment', enrollmentSchema);