// controllers/staff/attendance.controller.js
const Attendance = require('../../models/Attendance');
const Child = require('../../models/Child');
const StaffProfile = require('../../models/Staff');
const ApiError = require('../../utils/ApiError');

/**
 * Helper function to get staff's classroom
 */
const getStaffClassroom = async (userId, tenantId) => {
  const staffProfile = await StaffProfile.findOne({ 
    userId, 
    tenantId,
    status: 'active'
  });
  
  if (!staffProfile) {
    throw new ApiError(404, 'Staff profile not found');
  }
  
  if (!staffProfile.classroom) {
    throw new ApiError(403, 'No classroom assigned to this staff member');
  }
  
  return staffProfile.classroom;
};

/**
 * Helper function to get parent's children
 */
const getParentChildren = async (userId, tenantId) => {
  const children = await Child.find({
    tenantId,
    'parents.userId': userId,
    status: 'active'
  }).select('_id profile.firstName profile.lastName');
  
  if (!children || children.length === 0) {
    throw new ApiError(404, 'No children found for this parent');
  }
  
  return children;
};

/**
 * Verify child belongs to staff's classroom
 */
const verifyChildInClassroom = async (childId, staffClassroomId, tenantId) => {
  const child = await Child.findOne({
    _id: childId,
    tenantId,
    'classroom.current': staffClassroomId
  });
  
  if (!child) {
    throw new ApiError(404, 'Child not found in your classroom');
  }
  
  return child;
};

/**
 * Verify child belongs to parent
 */
const verifyChildBelongsToParent = async (childId, userId, tenantId) => {
  const child = await Child.findOne({
    _id: childId,
    tenantId,
    'parents.userId': userId
  });
  
  if (!child) {
    throw new ApiError(404, 'Child not found or you do not have access to this child');
  }
  
  return child;
};

// ==================== CREATE ATTENDANCE ====================
exports.createAttendance = async (req, res, next) => {
  try {
    const { childId, date, status, checkIn, checkOut, notes } = req.body;
    
    if (!childId || !date || !status) {
      return res.status(400).json({ 
        success: false, 
        message: 'childId, date, and status are required' 
      });
    }
    
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    // Verify child belongs to staff's classroom
    await verifyChildInClassroom(childId, staffClassroomId, req.tenantId);
    
    const attendance = await Attendance.create({
      tenantId: req.tenantId,
      childId,
      date,
      status,
      checkIn,
      checkOut,
      notes
    });
    
    res.status(201).json({ success: true, data: attendance });
  } catch (err) {
    next(err);
  }
};

// ==================== GET ATTENDANCE ====================
exports.getAttendance = async (req, res, next) => {
  try {
    const { childId, classroomId, date, startDate, endDate } = req.query;
    const userRole = req.user.role;
    
    const query = { tenantId: req.tenantId };
    
    // Date filtering
    if (date) {
      query.date = new Date(date);
    } else if (startDate && endDate) {
      query.date = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }
    
    // Role-based access control
    if (userRole === 'parent') {
      // Parent can only view their own children's attendance
      const parentChildren = await getParentChildren(req.user._id, req.tenantId);
      const childIds = parentChildren.map(c => c._id);
      
      // If specific child requested, verify parent has access
      if (childId) {
        await verifyChildBelongsToParent(childId, req.user._id, req.tenantId);
        query.childId = childId;
      } else {
        // Return all children for this parent
        query.childId = { $in: childIds };
      }
      
    } else if (userRole === 'staff' || userRole === 'admin') {
      // Staff/Admin access logic
      const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
      
      // Verify requested classroom matches staff's classroom
      if (classroomId && classroomId !== staffClassroomId.toString()) {
        return next(new ApiError(403, "You can only access attendance for your assigned classroom"));
      }
      
      // If specific child requested, verify access
      if (childId) {
        await verifyChildInClassroom(childId, staffClassroomId, req.tenantId);
        query.childId = childId;
      } else {
        // Get all children in staff's classroom
        const children = await Child.find({ 
          'classroom.current': staffClassroomId, 
          tenantId: req.tenantId 
        }).select('_id');
        
        query.childId = { $in: children.map(c => c._id) };
      }
    } else {
      return next(new ApiError(403, "Unauthorized access"));
    }
    
    const attendanceRecords = await Attendance.find(query)
      .populate('childId', 'profile.firstName profile.lastName')
      .populate('checkIn.recordedBy checkOut.recordedBy', 'profile.firstName profile.lastName')
      .sort({ date: -1 });
    
    res.json({ 
      success: true, 
      data: attendanceRecords,
      count: attendanceRecords.length
    });
  } catch (err) {
    next(err);
  }
};

// ==================== GET ATTENDANCE BY CHILD (Primarily for Parents) ====================
exports.getAttendanceByChild = async (req, res, next) => {
  try {
    const { childId } = req.params;
    const { startDate, endDate, limit = 30 } = req.query;
    const userRole = req.user.role;
    
    if (!childId) {
      return res.status(400).json({ 
        success: false, 
        message: 'childId is required' 
      });
    }
    
    // Verify access based on role
    if (userRole === 'parent') {
      await verifyChildBelongsToParent(childId, req.user._id, req.tenantId);
    } else if (userRole === 'staff' || userRole === 'admin') {
      const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
      await verifyChildInClassroom(childId, staffClassroomId, req.tenantId);
    } else {
      return next(new ApiError(403, "Unauthorized access"));
    }
    
    const query = {
      tenantId: req.tenantId,
      childId
    };
    
    // Date range filtering
    if (startDate && endDate) {
      query.date = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    } else {
      // Default to last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      query.date = { $gte: thirtyDaysAgo };
    }
    
    const attendanceRecords = await Attendance.find(query)
      .populate('childId', 'profile.firstName profile.lastName')
      .populate('checkIn.recordedBy checkOut.recordedBy', 'profile.firstName profile.lastName')
      .sort({ date: -1 })
      .limit(parseInt(limit));
    
    // Calculate attendance statistics
    const totalRecords = attendanceRecords.length;
    const presentCount = attendanceRecords.filter(r => r.status === 'present').length;
    const absentCount = attendanceRecords.filter(r => r.status === 'absent').length;
    const lateCount = attendanceRecords.filter(r => r.status === 'late').length;
    
    const stats = {
      total: totalRecords,
      present: presentCount,
      absent: absentCount,
      late: lateCount,
      attendanceRate: totalRecords > 0 ? ((presentCount / totalRecords) * 100).toFixed(2) + '%' : '0%'
    };
    
    res.json({ 
      success: true, 
      data: attendanceRecords,
      stats
    });
  } catch (err) {
    next(err);
  }
};

// ==================== UPDATE ATTENDANCE ====================
exports.updateAttendance = async (req, res, next) => {
  try {
    const updates = req.body;
    
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    // Find the attendance record and verify access
    const existingAttendance = await Attendance.findOne({
      _id: req.params.id,
      tenantId: req.tenantId
    }).populate('childId', 'classroom');
    
    if (!existingAttendance) {
      return next(new ApiError(404, 'Attendance not found'));
    }
    
    // Verify child is in staff's classroom
    if (existingAttendance.childId?.classroom?.current?.toString() !== staffClassroomId.toString()) {
      return next(new ApiError(403, "You don't have access to update this attendance record"));
    }
    
    const attendance = await Attendance.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );
    
    res.json({ success: true, data: attendance });
  } catch (err) {
    next(err);
  }
};

// ==================== DELETE ATTENDANCE ====================
exports.deleteAttendance = async (req, res, next) => {
  try {
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    // Find the attendance record and verify access
    const attendance = await Attendance.findOne({
      _id: req.params.id,
      tenantId: req.tenantId
    }).populate('childId', 'classroom');
    
    if (!attendance) {
      return next(new ApiError(404, 'Attendance not found'));
    }
    
    // Verify child is in staff's classroom
    if (attendance.childId?.classroom?.current?.toString() !== staffClassroomId.toString()) {
      return next(new ApiError(403, "You don't have access to delete this attendance record"));
    }
    
    await Attendance.findByIdAndDelete(req.params.id);
    
    res.json({ success: true, message: 'Attendance deleted successfully' });
  } catch (err) {
    next(err);
  }
};

// ==================== MARK ALL PRESENT ====================
exports.markAllPresent = async (req, res, next) => {
  try {
    const { classroomId, date } = req.body;
    
    if (!classroomId || !date) {
      return res.status(400).json({ 
        success: false, 
        message: 'classroomId and date are required' 
      });
    }
    
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    // Verify requested classroom matches staff's classroom
    if (classroomId !== staffClassroomId.toString()) {
      return next(new ApiError(403, "You can only mark attendance for your assigned classroom"));
    }
    
    const children = await Child.find({ 
      'classroom.current': staffClassroomId, 
      tenantId: req.tenantId 
    }).select('_id');
    
    const bulkOps = children.map(c => ({
      updateOne: {
        filter: { 
          childId: c._id, 
          date: new Date(date), 
          tenantId: req.tenantId 
        },
        update: { status: 'present' },
        upsert: true
      }
    }));
    
    await Attendance.bulkWrite(bulkOps);
    
    res.json({ success: true, message: 'All children marked as present' });
  } catch (err) {
    next(err);
  }
};

// ==================== REPORT DATA ====================
exports.getAttendanceReportData = async ({
  tenantId,
  childIds,
  classroomIds,
  dateRange,
  staffUserId,
  parentUserId
}) => {
  // Role-based access verification
  if (parentUserId) {
    // Parent can only access their own children's data
    const parentChildren = await getParentChildren(parentUserId, tenantId);
    const parentChildIds = parentChildren.map(c => c._id.toString());
    
    // If childIds provided, verify they belong to parent
    if (childIds?.length) {
      const hasAccess = childIds.every(id => parentChildIds.includes(id.toString()));
      if (!hasAccess) {
        throw new ApiError(403, "You don't have access to some of the requested children's data");
      }
    } else {
      // Use parent's children by default
      childIds = parentChildren.map(c => c._id);
    }
  } else if (staffUserId) {
    // Verify staff has access to the requested classroom
    const staffClassroomId = await getStaffClassroom(staffUserId, tenantId);
    
    // If classroomIds provided, verify staff owns it
    if (classroomIds?.length) {
      const hasAccess = classroomIds.some(id => id.toString() === staffClassroomId.toString());
      if (!hasAccess) {
        throw new ApiError(403, "You don't have access to this classroom's data");
      }
    }
  }
  
  const query = {
    tenantId,
    date: {
      $gte: new Date(dateRange.startDate),
      $lte: new Date(dateRange.endDate)
    }
  };
  
  if (childIds?.length) {
    query.childId = { $in: childIds };
  } else if (classroomIds?.length) {
    const children = await Child.find({
      tenantId,
      "classroom.current": { $in: classroomIds }
    }).select("_id");
    query.childId = { $in: children.map(c => c._id) };
  }
  
  const records = await Attendance.find(query)
    .populate({
      path: "childId",
      select: "profile.firstName profile.lastName classroom.current",
      populate: {
        path: "classroom.current",
        select: "name"
      }
    })
    .sort({ date: 1 });
  
  // Calculate statistics
  const stats = records.reduce(
    (acc, r) => {
      acc.total++;
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    },
    { total: 0 }
  );
  
  return {
    records,
    stats,
    summary: {
      attendanceRate: stats.total
        ? `${((stats.present || 0) / stats.total * 100).toFixed(2)}%`
        : "0%"
    }
  };
};