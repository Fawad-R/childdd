
// controllers/parent/child.controller.js
exports.getMyChildren = async (req, res, next) => {
  try {
    const children = await Child.find({
      tenantId: req.tenantId,
      'parents.userId': req.user._id
    })
      .populate('classroom.current')
      .populate('parents.userId', 'profile');
    
    res.json({
      success: true,
      data: children
    });
  } catch (error) {
    next(error);
  }
};

exports.getDailyLog = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { date } = req.query;
    
    const targetDate = date ? new Date(date) : new Date();
    targetDate.setHours(0, 0, 0, 0);
    
    const log = await ActivityLog.findOne({
      childId: id,
      date: { $gte: targetDate }
    }).populate('recordedBy', 'profile');
    
    res.json({
      success: true,
      data: log
    });
  } catch (error) {
    next(error);
  }
};

exports.getAttendanceHistory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { startDate, endDate, page = 1, limit = 30 } = req.query;
    
    const query = { childId: id };
    
    if (startDate && endDate) {
      query.date = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }
    
    const attendance = await Attendance.find(query)
      .sort({ date: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const count = await Attendance.countDocuments(query);
    
    res.json({
      success: true,
      data: {
        attendance,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        total: count
      }
    });
  } catch (error) {
    next(error);
  }
};
