// services/onboarding.service.js
const Onboarding = require('../models/Onboarding');

class OnboardingService {
  
  /**
   * Initialize onboarding for a new tenant
   */
  static async initializeOnboarding(tenantId) {
    // Check if already exists
    const existing = await Onboarding.findOne({ tenantId });
    if (existing) return existing;
    
    // Create new onboarding with all steps
    const onboarding = await Onboarding.create({
      tenantId,
      steps: [
        { stepName: 'account_created', completed: true, completedAt: new Date() },
        { stepName: 'basic_info', completed: false },
        { stepName: 'staff_added', completed: false },
        { stepName: 'classrooms_created', completed: false },
        { stepName: 'documents_uploaded', completed: false },
        { stepName: 'payment_method', completed: false },
        { stepName: 'children_enrolled', completed: false }
      ],
      currentStep: 'basic_info',
      status: 'Active'
    });
    
    return onboarding;
  }
  
  /**
   * Auto-detect and update onboarding progress
   */
  static async checkAndUpdateProgress(tenantId) {
    const onboarding = await Onboarding.findOne({ tenantId });
    if (!onboarding || onboarding.status === 'Completed') return;
    
    const Tenant = require('../models/Tenant');
    const User = require('../models/User');
    const Classroom = require('../models/Classroom');
    const Child = require('../models/Child');
    
    const tenant = await Tenant.findById(tenantId);
    
    // Check basic info
    if (tenant && tenant.name && tenant.location && tenant.phone) {
      await onboarding.completeStep('basic_info');
    }
    
    // Check staff added
    const staffCount = await User.countDocuments({ 
      tenantId, 
      role: { $in: ['admin', 'staff'] } 
    });
    if (staffCount > 0) {
      await onboarding.completeStep('staff_added');
    }
    
    // Check classrooms created
    const classroomCount = await Classroom.countDocuments({ tenantId });
    if (classroomCount > 0) {
      await onboarding.completeStep('classrooms_created');
    }
    
    // Check documents uploaded
    if (tenant && tenant.documents && tenant.documents.length > 0) {
      await onboarding.completeStep('documents_uploaded');
    }
    
    // Check payment method
    if (tenant && tenant.paymentMethod) {
      await onboarding.completeStep('payment_method');
    }
    
    // Check children enrolled
    const childCount = await Child.countDocuments({ tenantId });
    if (childCount > 0) {
      await onboarding.completeStep('children_enrolled');
    }
    
    return onboarding;
  }
  
  /**
   * Get onboarding statistics
   */
  static async getOnboardingStats() {
    const [active, completed, stuck, total] = await Promise.all([
      Onboarding.countDocuments({ status: 'Active' }),
      Onboarding.countDocuments({ status: 'Completed' }),
      Onboarding.countDocuments({ status: 'Stuck' }),
      Onboarding.countDocuments({})
    ]);
    
    const completionRate = total > 0 
      ? Math.round((completed / total) * 100) 
      : 0;
    
    return {
      active,
      completed,
      stuck,
      completionRate
    };
  }
  
  /**
   * Get recent onboarding sessions
   */
  static async getRecentOnboarding(limit = 10) {
    const onboardings = await Onboarding.find()
      .populate('tenantId', 'name location')
      .sort({ lastActivityAt: -1 })
      .limit(limit);
    
    return onboardings.map(ob => ({
      id: ob._id,
      name: ob.tenantId?.name || 'Unknown Daycare',
      progress: ob.progressPercentage,
      status: ob.status,
      step: ob.getCurrentStepDetails().label,
      lastActivity: this.getTimeAgo(ob.lastActivityAt),
      stuckReason: ob.stuckReason
    }));
  }
  
  /**
   * Helper: Get time ago
   */
  static getTimeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);
    
    const intervals = {
      year: 31536000,
      month: 2592000,
      week: 604800,
      day: 86400,
      hour: 3600,
      minute: 60
    };
    
    for (const [unit, secondsInUnit] of Object.entries(intervals)) {
      const interval = Math.floor(seconds / secondsInUnit);
      if (interval >= 1) {
        return `${interval} ${unit}${interval > 1 ? 's' : ''} ago`;
      }
    }
    
    return 'Just now';
  }
}

module.exports = OnboardingService;