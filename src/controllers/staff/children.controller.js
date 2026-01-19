// controllers/staff/children.controller.js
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
 * Get all children in staff's assigned classroom
 */
exports.getAllChildren = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 10, search } = req.query;
    
    // Get staff's classroom
    const classroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    const query = { 
      tenantId: req.tenantId,
      'classroom.current': classroomId
    };
    
    if (status) query['enrollment.status'] = status;
    if (search) {
      query.$or = [
        { 'profile.firstName': { $regex: search, $options: 'i' } },
        { 'profile.lastName': { $regex: search, $options: 'i' } }
      ];
    }
    
    const children = await Child.find(query)
      .populate('parents.userId', 'profile email')
      .populate('classroom.current')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });
    
    const count = await Child.countDocuments(query);
    
    res.json({
      success: true,
      data: {
        children,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        total: count
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get child by ID (only if in staff's classroom)
 */
exports.getChildById = async (req, res, next) => {
  try {
    const classroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    const child = await Child.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
      'classroom.current': classroomId
    })
      .populate('parents.userId')
      .populate('classroom.current');
    
    if (!child) {
      return next(new ApiError(404, 'Child not found in your classroom'));
    }
    
    res.json({
      success: true,
      data: child
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get children list (simplified version for staff)
 */
exports.getChildrenList = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search } = req.query;

    const classroomId = await getStaffClassroom(req.user._id, req.tenantId);

    const query = { 
      tenantId: req.tenantId,
      'classroom.current': classroomId
    };

    if (search) {
      query.$or = [
        { 'profile.firstName': { $regex: search, $options: 'i' } },
        { 'profile.lastName': { $regex: search, $options: 'i' } },
        { 'enrollment.enrollmentId': { $regex: search, $options: 'i' } }
      ];
    }

    const children = await Child.find(query)
      .populate('parents.userId', 'profile.firstName profile.lastName')
      .populate('classroom.current', 'title grade')
      .select('profile enrollment status parents classroom')
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit);

    const total = await Child.countDocuments(query);

    return res.json({
      success: true,
      data: {
        children,
        pagination: {
          total,
          totalPages: Math.ceil(total / limit),
          currentPage: Number(page)
        }
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get child profile (only if in staff's classroom)
 */
exports.getChildProfile = async (req, res, next) => {
  try {
    const classroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    const child = await Child.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
      'classroom.current': classroomId
    })
      .populate('parents.userId', 'profile email phone')
      .populate('classroom.current', 'title grade teacher')
      .populate('classroom.history.classroom', 'title grade teacher');

    if (!child) return next(new ApiError(404, 'Child not found in your classroom'));

    return res.json({
      success: true,
      data: {
        basic: {
          name: child.fullName,
          age: child.age,
          dob: child.profile.dateOfBirth,
          gender: child.profile.gender,
          avatar: child.profile.avatar
        },
        enrollment: child.enrollment,
        classroom: {
          current: child.classroom.current,
          history: child.classroom.history
        },
        medical: {
          allergies: child.profile.allergies,
          medicalConditions: child.profile.medicalConditions,
          specialNeeds: child.profile.specialNeeds
        },
        parents: child.parents,
        emergencyContacts: child.emergencyContacts,
        documents: child.documents
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get medical alerts for children in staff's classroom
 */
exports.getMedicalAlerts = async (req, res, next) => {
  try {
    const classroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    const children = await Child.find({
      tenantId: req.tenantId,
      'classroom.current': classroomId,
      'profile.allergies.0': { $exists: true }
    }).select('profile.firstName profile.lastName profile.allergies classroom.current');

    return res.json({
      success: true,
      data: children
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get documents by child (only if in staff's classroom)
 */
exports.getDocumentsByChild = async (req, res, next) => {
  try {
    const classroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    const child = await Child.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
      'classroom.current': classroomId
    }).select('documents profile.firstName profile.lastName');

    if (!child) return next(new ApiError(404, 'Child not found in your classroom'));

    return res.json({
      success: true,
      data: child.documents
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get children stats for staff's classroom
 */
exports.getChildrenStats = async (req, res, next) => {
  try {
    const classroomId = await getStaffClassroom(req.user._id, req.tenantId);

    const total = await Child.countDocuments({ 
      tenantId: req.tenantId,
      'classroom.current': classroomId
    });
    
    const active = await Child.countDocuments({ 
      tenantId: req.tenantId,
      'classroom.current': classroomId,
      status: 'active' 
    });

    const medicalAlerts = await Child.countDocuments({
      tenantId: req.tenantId,
      'classroom.current': classroomId,
      'profile.allergies.0': { $exists: true }
    });

    const signedDocs = await Child.aggregate([
      { $match: { 
        tenantId: req.tenantId,
        'classroom.current': classroomId
      }},
      { $unwind: '$documents' },
      { $count: 'count' }
    ]);

    return res.json({
      success: true,
      data: {
        totalChildren: total,
        activeStudents: active,
        medicalAlerts,
        signedDocuments: signedDocs[0]?.count || 0
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get children by classroom (staff can only access their own classroom)
 */
exports.getChildrenByClassroom = async (req, res, next) => {
  try {
    const mongoose = require("mongoose");
    
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    const requestedClassroomId = new mongoose.Types.ObjectId(req.params.id);

    // Verify staff is requesting their own classroom
    if (staffClassroomId.toString() !== requestedClassroomId.toString()) {
      return next(new ApiError(403, 'You can only access children in your assigned classroom'));
    }

    const { search = "", page = 1, limit = 50 } = req.query;

    const query = {
      tenantId: req.tenantId,
      "classroom.current": requestedClassroomId,
    };

    if (search) {
      query.$or = [
        { "profile.firstName": { $regex: search, $options: "i" } },
        { "profile.lastName": { $regex: search, $options: "i" } },
      ];
    }

    const children = await Child.find(query)
      .populate("classroom.current", "title grade teacher")
      .populate("parents.userId", "profile.firstName profile.lastName")
      .select("profile classroom enrollment parents")
      .limit(Number(limit))
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Child.countDocuments(query);

    res.json({
      success: true,
      data: {
        children,
        pagination: {
          total,
          totalPages: Math.ceil(total / limit),
          currentPage: Number(page),
        },
      },
    });
  } catch (err) {
    next(err);
  }
};