
// ============================================================================
// ADDITIONAL CONTROLLERS (Staff & Parent)
// ============================================================================

// controllers/staff/attendance.controller.js
const { Attendance } = require('../../models/Attendance');

exports.getTodayAttendance = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const attendance = await Attendance.find({
      tenantId: req.tenantId,
      date: { $gte: today }
    })
      .populate('childId', 'profile classroom')
      .sort({ 'checkIn.time': -1 });
    
    res.json({
      success: true,
      data: attendance
    });
  } catch (error) {
    next(error);
  }
};

exports.checkIn = async (req, res, next) => {
  try {
    const { childId, droppedBy, temperature, healthCheck } = req.body;
    
    const attendance = await Attendance.create({
      tenantId: req.tenantId,
      childId,
      date: new Date(),
      status: 'present',
      checkIn: {
        time: new Date(),
        method: 'manual',
        recordedBy: req.user._id,
        droppedBy,
        temperature,
        healthCheck
      }
    });
    
    res.status(201).json({
      success: true,
      message: 'Child checked in successfully',
      data: attendance
    });
  } catch (error) {
    next(error);
  }
};

exports.checkOut = async (req, res, next) => {
  try {
    const { attendanceId, pickedUpBy, authorizedPickup } = req.body;
    
    const attendance = await Attendance.findByIdAndUpdate(
      attendanceId,
      {
        checkOut: {
          time: new Date(),
          method: 'manual',
          recordedBy: req.user._id,
          pickedUpBy,
          authorizedPickup
        }
      },
      { new: true }
    );
    
    res.json({
      success: true,
      message: 'Child checked out successfully',
      data: attendance
    });
  } catch (error) {
    next(error);
  }
};
