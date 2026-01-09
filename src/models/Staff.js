// ============================================================================
// 5. STAFF PROFILE MODEL - Extended info for staff members

const { default: mongoose } = require("mongoose");

// ============================================================================
const staffProfileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true
  },
  employeeId: {
    type: String,
    required: true,
    unique: true
  },
  employment: {
    position: {
      type: String,
      required: true
    },
    department: String,
    hireDate: {
      type: Date,
      required: true
    },
    employmentType: {
      type: String,
      enum: ['full-time', 'part-time', 'contract'],
      default: 'full-time'
    },
    status: {
      type: String,
      enum: ['active', 'on-leave', 'terminated'],
      default: 'active'
    },
    terminationDate: Date,
    salary: Number
  },
  qualifications: [{
    degree: String,
    institution: String,
    year: Number,
    field: String
  }],
  certifications: [{
    name: String,
    issuingOrganization: String,
    issueDate: Date,
    expiryDate: Date,
    certificateUrl: String
  }],
  assignedClassrooms: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Classroom'
  }],
  schedule: {
    workDays: [String],
    shiftStart: String,
    shiftEnd: String,
    breakDuration: Number
  },
  emergencyContact: {
    name: String,
    relationship: String,
    phone: String,
    email: String
  },
  documents: [{
    type: {
      type: String,
      enum: ['resume', 'background_check', 'reference', 'id', 'contract', 'other']
    },
    name: String,
    url: String,
    uploadedAt: Date,
    expiryDate: Date
  }],
  backgroundCheck: {
    completed: {
      type: Boolean,
      default: false
    },
    completedDate: Date,
    expiryDate: Date,
    status: {
      type: String,
      enum: ['pending', 'cleared', 'flagged']
    },
    notes: String
  },
  notes: String
}, {
  timestamps: true
});

staffProfileSchema.index({ userId: 1 });
staffProfileSchema.index({ tenantId: 1 });
staffProfileSchema.index({ employeeId: 1 });

module.exports = mongoose.model('StaffProfile', staffProfileSchema);
