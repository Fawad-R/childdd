// ============================================================================
// 16. ENROLLMENT APPLICATION MODEL
// ============================================================================
const { default: mongoose } = require("mongoose");

const enrollmentApplicationSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  // applicationNumber: {
  //   type: String,
  //   required: true,
  //   unique: true
  // },
  applicationNumber: {
  type: String,
  default: () => `ENR-${Date.now()}`
},

  // childInfo: {
  //   firstName: { type: String, required: true },
  //   lastName: { type: String, required: true },
  //   dateOfBirth: { type: Date, required: true },
  //   gender: String,
  //   allergies: [String],
  //   medicalConditions: [String],
  //   specialNeeds: String
  // },
  childId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "Child",
  required: true
},

  parentInfo: [{
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    relationship: String,
    address: {
      street: String,
      city: String,
      state: String,
      zipCode: String
    }
  }],
  emergencyContacts: [{
    name: String,
    phone: String,
    relationship: String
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
    preferredDays: [String]
  },
  documents: [{
    type: String,
    name: String,
    url: String,
    uploadedAt: Date
  }],
  status: {
    type: String,
    enum: ['submitted', 'under-review', 'approved', 'rejected', 'waitlisted'],
    default: 'submitted'
  },
  reviewNotes: String,
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  reviewedAt: Date,
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

enrollmentApplicationSchema.index({ tenantId: 1, status: 1 });
enrollmentApplicationSchema.index({ applicationNumber: 1 });

module.exports = mongoose.model('EnrollmentApplication', enrollmentApplicationSchema);
