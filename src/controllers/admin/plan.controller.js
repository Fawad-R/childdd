const { default: mongoose } = require('mongoose');
const Plan = require('../../models/Plan');
const Child = require('../../models/Child');
const ApiError = require('../../utils/ApiError');

/**
 * @desc    Get all billing plans for a tenant
 * @route   GET /api/admin/billing-plans
 * @access  Admin
 */
exports.getAllPlans = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const {
      status,
      planType,
      page = 1,
      limit = 10,
      startDate,
      endDate,
    } = req.query;

    // Build filter
    const filter = { tenantId };

    if (status) filter.status = status;
    if (planType) filter.planType = planType;

    // Date range filter (createdAt)
    if (startDate || endDate) {
      filter.createdAt = {};

      if (startDate) {
        filter.createdAt.$gte = new Date(startDate);
      }

      if (endDate) {
        // Include full end day
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const plans = await Plan.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('createdBy', 'firstName lastName email');

    const total = await Plan.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: plans,
      pagination: {
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    next(error);
  }
};


/**
 * @desc    Get single billing plan by ID
 * @route   GET /api/admin/billing-plans/:id
 * @access  Admin
 */
exports.getPlanById = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const planId = req.params.id;

    const plan = await Plan.findOne({ _id: planId, tenantId })
      .populate('createdBy', 'firstName lastName email');

    if (!plan) {
      return next(new ApiError(404, 'Plan not found'));
    }

    // Get enrolled children for this plan
    const enrolledChildren = await Child.find({
      tenantId,
      'billingInfo.planId': planId,
      status: 'active',
    }).select('profile.firstName profile.lastName');

    res.status(200).json({
      success: true,
      data: {
        ...plan.toObject(),
        enrolledChildren,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a new billing plan
 * @route   POST /api/admin/billing-plans
 * @access  Admin
 */
exports.createPlan = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const userId = req.user._id;

    const {
      planName,
      planType,
      feeAmount,
      billingCycle,
      startDate,
      status,
      description,
      currency,
    } = req.body;

    // Validation
    if (!planName || !feeAmount) {
      return next(new ApiError(400, 'Plan name and fee amount are required'));
    }

    // Check for duplicate plan name in tenant
    const existingPlan = await Plan.findOne({
      tenantId,
      planName: { $regex: new RegExp(`^${planName}$`, 'i') },
    });

    if (existingPlan) {
      return next(
        new ApiError(400, 'A plan with this name already exists')
      );
    }

    // Create new plan
    const newPlan = await Plan.create({
      tenantId,
      planName,
      planType: planType || 'Full Time',
      feeAmount: parseFloat(feeAmount),
      billingCycle: billingCycle || 'Monthly',
      startDate: startDate || new Date(),
      status: status || 'Active',
      description,
      currency: currency || 'USD',
      createdBy: userId,
    });

    res.status(201).json({
      success: true,
      message: 'Billing plan created successfully',
      data: newPlan,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a billing plan
 * @route   PUT /api/admin/billing-plans/:id
 * @access  Admin
 */
exports.updatePlan = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const planId = req.params.id;

    const {
      planName,
      planType,
      feeAmount,
      billingCycle,
      startDate,
      status,
      description,
      currency,
    } = req.body;

    // Find plan
    const plan = await Plan.findOne({ _id: planId, tenantId });

    if (!plan) {
      return next(new ApiError(404, 'Plan not found'));
    }

    // Check for duplicate plan name (excluding current plan)
    if (planName && planName !== plan.planName) {
      const existingPlan = await Plan.findOne({
        tenantId,
        _id: { $ne: planId },
        planName: { $regex: new RegExp(`^${planName}$`, 'i') },
      });

      if (existingPlan) {
        return next(
          new ApiError(400, 'A plan with this name already exists')
        );
      }
    }

    // Update fields
    if (planName) plan.planName = planName;
    if (planType) plan.planType = planType;
    if (feeAmount) plan.feeAmount = parseFloat(feeAmount);
    if (billingCycle) plan.billingCycle = billingCycle;
    if (startDate) plan.startDate = startDate;
    if (status) plan.status = status;
    if (description !== undefined) plan.description = description;
    if (currency) plan.currency = currency;

    await plan.save();

    res.status(200).json({
      success: true,
      message: 'Billing plan updated successfully',
      data: plan,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a billing plan
 * @route   DELETE /api/admin/billing-plans/:id
 * @access  Admin
 */
exports.deletePlan = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const planId = req.params.id;

    // Find plan
    const plan = await Plan.findOne({ _id: planId, tenantId });

    if (!plan) {
      return next(new ApiError(404, 'Plan not found'));
    }

    // Check if plan has enrolled children
    const enrolledCount = await Child.countDocuments({
      tenantId,
      'billingInfo.planId': planId,
      status: 'active',
    });

    if (enrolledCount > 0) {
      return next(
        new ApiError(
          400,
          `Cannot delete plan. ${enrolledCount} children are currently enrolled in this plan. Please reassign them first.`
        )
      );
    }

    // Delete plan
    await Plan.deleteOne({ _id: planId });

    res.status(200).json({
      success: true,
      message: 'Billing plan deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get plan statistics
 * @route   GET /api/admin/billing-plans/stats
 * @access  Admin
 */
exports.getPlanStats = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;

    const stats = await Plan.aggregate([
      { $match: { tenantId: new mongoose.Types.ObjectId(tenantId) } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalRevenue: { $sum: '$feeAmount' },
          avgFee: { $avg: '$feeAmount' },
        },
      },
    ]);

    const totalPlans = await Plan.countDocuments({ tenantId });
    const activePlans = await Plan.countDocuments({ tenantId, status: 'Active' });

    res.status(200).json({
      success: true,
      data: {
        totalPlans,
        activePlans,
        stats,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Assign plan to child
 * @route   POST /api/admin/billing-plans/:id/assign
 * @access  Admin
 */
exports.assignPlanToChild = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const planId = req.params.id;
    const { childId, customAmount, discount } = req.body;

    // Validate plan exists
    const plan = await Plan.findOne({ _id: planId, tenantId, status: 'Active' });

    if (!plan) {
      return next(new ApiError(404, 'Active plan not found'));
    }

    // Validate child exists
    const child = await Child.findOne({ _id: childId, tenantId });

    if (!child) {
      return next(new ApiError(404, 'Child not found'));
    }

    // Update child's billing info
    child.billingInfo = {
      planId,
      customAmount: customAmount || null,
      discount: discount || 0,
    };

    await child.save();

    // Update enrolled children count
    await Plan.findByIdAndUpdate(planId, {
      $inc: { enrolledChildrenCount: 1 },
    });

    res.status(200).json({
      success: true,
      message: 'Plan assigned to child successfully',
      data: child,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = exports;