// models/Onboarding.js
const mongoose = require('mongoose');

const onboardingStepSchema = new mongoose.Schema({
  stepName: {
    type: String,
    required: true,
    enum: [
      'account_created',
      'basic_info',
      'staff_added',
      'classrooms_created',
      'documents_uploaded',
      'payment_method',
      'children_enrolled'
    ]
  },
  completed: {
    type: Boolean,
    default: false
  },
  completedAt: Date,
  skipped: {
    type: Boolean,
    default: false
  }
});

const onboardingSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    unique: true
  },
  status: {
    type: String,
    enum: ['Active', 'Completed', 'Stuck', 'Abandoned'],
    default: 'Active'
  },
  currentStep: {
    type: String,
    default: 'basic_info'
  },
  steps: [onboardingStepSchema],
  progressPercentage: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  startedAt: {
    type: Date,
    default: Date.now
  },
  completedAt: Date,
  lastActivityAt: {
    type: Date,
    default: Date.now
  },
  stuckReason: String, // Why they're stuck (e.g., "No activity for 7 days")
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User' // Support person assigned to help
  }
}, {
  timestamps: true
});

// Calculate progress percentage before saving
onboardingSchema.pre('save', function(next) {
  const completedSteps = this.steps.filter(s => s.completed).length;
  const totalSteps = this.steps.length;
  
  this.progressPercentage = totalSteps > 0 
    ? Math.round((completedSteps / totalSteps) * 100) 
    : 0;
  
  // Auto-complete if all steps done
  if (this.progressPercentage === 100 && this.status !== 'Completed') {
    this.status = 'Completed';
    this.completedAt = new Date();
  }
  
  // Mark as stuck if no activity for 7 days and not completed
  const daysSinceActivity = (Date.now() - this.lastActivityAt) / (1000 * 60 * 60 * 24);
  if (daysSinceActivity > 7 && this.status === 'Active' && this.progressPercentage < 100) {
    this.status = 'Stuck';
    this.stuckReason = `No activity for ${Math.floor(daysSinceActivity)} days`;
  }
  
  next();
});

// Method to mark step as complete
onboardingSchema.methods.completeStep = function(stepName) {
  const step = this.steps.find(s => s.stepName === stepName);
  if (step && !step.completed) {
    step.completed = true;
    step.completedAt = new Date();
    this.lastActivityAt = new Date();
    
    // Move to next step
    const stepIndex = this.steps.findIndex(s => s.stepName === stepName);
    if (stepIndex < this.steps.length - 1) {
      this.currentStep = this.steps[stepIndex + 1].stepName;
    }
  }
  return this.save();
};

// Method to get current step details
onboardingSchema.methods.getCurrentStepDetails = function() {
  const stepLabels = {
    'account_created': 'Account Created',
    'basic_info': 'Complete Basic Information',
    'staff_added': 'Add Staff Members',
    'classrooms_created': 'Create Classrooms',
    'documents_uploaded': 'Upload Required Documents',
    'payment_method': 'Add Payment Method',
    'children_enrolled': 'Enroll First Children'
  };
  
  return {
    stepName: this.currentStep,
    label: stepLabels[this.currentStep] || this.currentStep,
    progress: this.progressPercentage
  };
};

onboardingSchema.index({ tenantId: 1 });
onboardingSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Onboarding', onboardingSchema);