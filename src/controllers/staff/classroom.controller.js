// controllers/staff/classroom.controller.js
const StaffProfile = require('../../models/Staff');
const Classroom = require('../../models/Classroom');
const Child = require('../../models/Child');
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
 * Get all classrooms (staff can only see their assigned classroom)
 */
exports.getAllClassrooms = async (req, res, next) => {
  try {
    const classroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    const classroom = await Classroom.findOne({ 
      _id: classroomId,
      tenantId: req.tenantId 
    }).lean();

    if (!classroom) {
      return next(new ApiError(404, 'Classroom not found'));
    }

    // Get student and staff counts for this classroom
    const [studentCount, staffCount] = await Promise.all([
      Child.countDocuments({ 'classroom.current': classroomId }),
      StaffProfile.countDocuments({ classroom: classroomId })
    ]);

    const data = [{
      ...classroom,
      totalStudents: studentCount,
      totalStaff: staffCount,
    }];

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

/**
 * Get classroom by ID (staff can only access their assigned classroom)
 */
exports.getClassroomById = async (req, res, next) => {
  const { id } = req.params;
  
  try {
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    // Verify staff is requesting their own classroom
    if (staffClassroomId.toString() !== id) {
      return next(new ApiError(403, 'You can only access your assigned classroom'));
    }

    const classroom = await Classroom.findOne({ 
      _id: id, 
      tenantId: req.tenantId 
    }).populate('teacher', 'email profile');

    if (!classroom) {
      return next(new ApiError(404, 'Classroom not found'));
    }

    res.json({ success: true, data: classroom });

  } catch (err) {
    console.error('Error fetching classroom:', err);
    next(err instanceof ApiError ? err : new ApiError(500, 'Failed to fetch classroom'));
  }
};

/**
 * Staff cannot create classrooms
 */
exports.createClassroom = async (req, res, next) => {
  return next(new ApiError(403, 'Staff members cannot create classrooms'));
};

/**
 * Staff cannot update classrooms
 */
exports.updateClassroom = async (req, res, next) => {
  return next(new ApiError(403, 'Staff members cannot update classrooms'));
};

/**
 * Staff cannot delete classrooms
 */
exports.deleteClassroom = async (req, res, next) => {
  return next(new ApiError(403, 'Staff members cannot delete classrooms'));
};