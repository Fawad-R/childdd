const ActivityLog = require('../../models/Activity');
const ApiError = require('../../utils/ApiError');

// ======================== CREATE ========================
exports.createActivityLog = async (req, res, next) => {
  try {
    const { tenantId, childId } = req.body;

    if (!tenantId || !childId) {
      return next(new ApiError(400, "tenantId and childId are required"));
    }

    const log = await ActivityLog.create({
      ...req.body,
      recordedBy: req.user?._id   // assuming auth middleware sets req.user
    });

    res.status(201).json({
      success: true,
      message: "Activity log created successfully",
      data: log
    });
  } catch (err) {
    next(err);
  }
};

// ======================== GET ALL ========================
exports.getActivityLogs = async (req, res, next) => {
  try {
    const { childId, date, page = 1, limit = 20, tenantId } = req.query;

    const filter = {};
    if (tenantId) filter.tenantId = tenantId;
    if (childId) filter.childId = childId;
    if (date) filter.date = new Date(date);

    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      ActivityLog.find(filter)
        .populate('childId', 'firstName lastName dateOfBirth')
        .populate('recordedBy', 'profile firstName lastName')
        .sort({ date: -1 })
        .skip(skip)
        .limit(Number(limit)),

      ActivityLog.countDocuments(filter)
    ]);

    res.json({
      success: true,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit)
      },
      data: logs
    });
  } catch (err) {
    next(err);
  }
};

// ======================== GET BY ID ========================
exports.getActivityLogById = async (req, res, next) => {
  try {
    const log = await ActivityLog.findById(req.params.id)
      .populate('childId', 'firstName lastName dateOfBirth')
      .populate('recordedBy', 'profile');

    if (!log) {
      return next(new ApiError(404, "Log not found"));
    }

    res.json({
      success: true,
      data: log
    });
  } catch (err) {
    next(err);
  }
};

// ======================== UPDATE ========================
exports.updateActivityLog = async (req, res, next) => {
  try {
    const log = await ActivityLog.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    if (!log) {
      return next(new ApiError(404, "Log not found"));
    }

    res.json({
      success: true,
      message: "Activity log updated",
      data: log
    });
  } catch (err) {
    next(err);
  }
};

// ======================== DELETE ========================
exports.deleteActivityLog = async (req, res, next) => {
  try {
    const log = await ActivityLog.findByIdAndDelete(req.params.id);

    if (!log) {
      return next(new ApiError(404, "Log not found"));
    }

    res.json({
      success: true,
      message: "Activity log deleted"
    });
  } catch (err) {
    next(err);
  }
};
