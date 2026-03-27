// controllers/superadmin/onboarding.controller.js
const OnboardingService = require('../../services/onboarding.service');
const Onboarding = require('../../models/Onboarding');
const ApiError = require('../../utils/ApiError');

/**
 * Get onboarding statistics
 */
exports.getOnboardingStats = async (req, res, next) => {
  try {
    const stats = await OnboardingService.getOnboardingStats();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get recent onboarding sessions
 */
exports.getRecentOnboarding = async (req, res, next) => {
  try {
    const { limit } = req.query;
    // = 10 
    const sessions = await OnboardingService.getRecentOnboarding(Number(limit));
    
    res.json({
      success: true,
      data: sessions
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get all onboarding sessions with filters
 */
exports.getAllOnboarding = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    
    const query = {};
    if (status) query.status = status;
    
    const onboardings = await Onboarding.find(query)
      .populate('tenantId', 'name location')
      .populate('assignedTo', 'name email')
      .sort({ lastActivityAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit);
    
    const total = await Onboarding.countDocuments(query);
    
    const formatted = onboardings.map(ob => ({
      id: ob._id,
      tenant: ob.tenantId?.name || 'Unknown',
      progress: ob.progressPercentage,
      status: ob.status,
      currentStep: ob.getCurrentStepDetails().label,
      lastActivity: OnboardingService.getTimeAgo(ob.lastActivityAt),
      stuckReason: ob.stuckReason,
      assignedTo: ob.assignedTo?.name || 'Unassigned'
    }));
    
    res.json({
      success: true,
      data: formatted,
      pagination: {
        total,
        totalPages: Math.ceil(total / limit),
        currentPage: Number(page)
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get single onboarding details
 */
exports.getOnboardingById = async (req, res, next) => {
  try {
    const onboarding = await Onboarding.findById(req.params.id)
      .populate('tenantId', 'name location phone email')
      .populate('assignedTo', 'name email');
    
    if (!onboarding) {
      return next(new ApiError(404, 'Onboarding not found'));
    }
    
    res.json({
      success: true,
      data: onboarding
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Manually mark step as complete
 */
exports.completeStep = async (req, res, next) => {
  try {
    const { stepName } = req.body;
    
    const onboarding = await Onboarding.findById(req.params.id);
    if (!onboarding) {
      return next(new ApiError(404, 'Onboarding not found'));
    }
    
    await onboarding.completeStep(stepName);
    
    res.json({
      success: true,
      message: 'Step marked as complete',
      data: onboarding
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Assign support person to help stuck onboarding
 */
exports.assignSupport = async (req, res, next) => {
  try {
    const { userId } = req.body;
    
    const onboarding = await Onboarding.findByIdAndUpdate(
      req.params.id,
      { assignedTo: userId },
      { new: true }
    ).populate('assignedTo', 'name email');
    
    if (!onboarding) {
      return next(new ApiError(404, 'Onboarding not found'));
    }
    
    res.json({
      success: true,
      message: 'Support assigned successfully',
      data: onboarding
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Refresh onboarding progress (re-check all steps)
 */
exports.refreshProgress = async (req, res, next) => {
  try {
    const onboarding = await Onboarding.findById(req.params.id);
    if (!onboarding) {
      return next(new ApiError(404, 'Onboarding not found'));
    }
    
    const updated = await OnboardingService.checkAndUpdateProgress(onboarding.tenantId);
    
    res.json({
      success: true,
      message: 'Progress refreshed',
      data: updated
    });
  } catch (err) {
    next(err);
  }
};