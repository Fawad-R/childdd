// controllers/staff/activity.controller.js
const { ActivityLog } = require('../../models/Activity');
const activityService = require('../../services/activity.service');

exports.createActivityLog = async (req, res, next) => {
  try {
    const { childId, ...logData } = req.body;
    
    const log = await activityService.createDailyLog(
      childId,
      logData,
      req.user._id
    );
    
    res.status(201).json({
      success: true,
      message: 'Activity log created',
      data: log
    });
  } catch (error) {
    next(error);
  }
};

exports.getTodayActivities = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const activities = await ActivityLog.find({
      tenantId: req.tenantId,
      date: { $gte: today },
      recordedBy: req.user._id
    }).populate('childId', 'profile');
    
    res.json({
      success: true,
      data: activities
    });
  } catch (error) {
    next(error);
  }
};
