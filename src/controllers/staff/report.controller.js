// controllers/staff/report.controller.js
const Report = require("../../models/Report");
const Attendance = require("../../models/Attendance");
const ActivityLog = require("../../models/Activity");
const Child = require("../../models/Child");
const Classroom = require("../../models/Classroom");
const StaffProfile = require("../../models/Staff");
const ApiError = require("../../utils/ApiError");
const {
  getAttendanceReportData
} = require("../../controllers/staff/attendance.controller");
const {
  getActivityReportData
} = require("../../controllers/staff/activity.controller");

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
 * Verify child belongs to staff's classroom
 */
const verifyChildInClassroom = async (childId, staffClassroomId, tenantId) => {
  const child = await Child.findOne({
    _id: childId,
    tenantId,
    'classroom.current': staffClassroomId
  }).populate("classroom.current", "name");

  if (!child) {
    throw new ApiError(404, 'Child not found in your classroom');
  }

  return child;
};

// ============================================================================
// CREATE REPORT (Staff can only create reports for their classroom children)
// ============================================================================
exports.createReport = async (req, res, next) => {
  try {
    const {
      type,
      childId,
      classId,
      dateRange,
      format,
      expiresAt
    } = req.body;

    const tenantId = req.tenantId;
    const generatedBy = req.user._id;

    // ---------------- VALIDATION ----------------
    if (!type) throw new ApiError(400, "Report type is required");
    if (!childId) throw new ApiError(400, "Child is required");
    if (!classId) throw new ApiError(400, "Class is required");
    if (!dateRange?.startDate || !dateRange?.endDate)
      throw new ApiError(400, "Date range is required");

    // ---------------- GET STAFF'S CLASSROOM ----------------
    const staffClassroomId = await getStaffClassroom(req.user._id, tenantId);

    // ---------------- VERIFY CLASSROOM MATCHES ----------------
    if (staffClassroomId.toString() !== classId) {
      throw new ApiError(403, "You can only create reports for your assigned classroom");
    }

    // ---------------- VERIFY CHILD IN STAFF'S CLASSROOM ----------------
    const child = await verifyChildInClassroom(childId, staffClassroomId, tenantId);

    // ---------------- VERIFY CLASSROOM ----------------
    const classroom = await Classroom.findOne({
      _id: classId,
      tenantId
    });

    if (!classroom) throw new ApiError(404, "Classroom not found");

    // ---------------- REPORT FILTERS ----------------
    const filters = {
      childIds: [child._id],
      classroomIds: [classroom._id]
    };

    // ---------------- GENERATE DATA ----------------
    let data;

    if (type === "attendance") {
      data = await getAttendanceReportData({
        tenantId,
        ...filters,
        dateRange
      });
    } else if (type === "activity") {
      data = await getActivityReportData({
        tenantId,
        ...filters,
        dateRange
      });
    } else {
      throw new ApiError(400, "Invalid report type");
    }

    // ---------------- SAVE REPORT ----------------
    const report = await Report.create({
      tenantId,
      generatedBy,
      childId: child._id,
      classId: classroom._id,
      name: `${child.fullName} - ${type} report`,
      type,
      dateRange,
      filters,
      data,
      format: format || "pdf",
      expiresAt,
      status: "completed"
    });

    res.status(201).json({
      success: true,
      message: "Report generated successfully",
      data: report
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// GET ALL REPORTS (Staff can only see reports for their classroom)
// ============================================================================
exports.getReports = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, tenantId);

    // Find all reports for this classroom
    const reports = await Report.find({ 
      tenantId,
      classId: staffClassroomId
    }).sort({ createdAt: -1 });

    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// GET REPORTS BY CHILD (Staff can only access their classroom children)
// ============================================================================
exports.getReportsByChild = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const childId = req.params.id;

    if (!childId) {
      return res.status(400).json({ success: false, message: "childId is required" });
    }

    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, tenantId);

    // Verify child is in staff's classroom
    await verifyChildInClassroom(childId, staffClassroomId, tenantId);

    // Find reports for the child
    const reports = await Report.find({ 
      tenantId, 
      childId 
    }).sort({ createdAt: -1 });

    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// GET REPORT BY ID (Staff can only access their classroom reports)
// ============================================================================
exports.getReportById = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, tenantId);
    
    const report = await Report.findOne({
      _id: req.params.id,
      tenantId,
      classId: staffClassroomId // ✅ Only reports for staff's classroom
    });
    
    if (!report) {
      return next(new ApiError(404, "Report not found or you don't have access"));
    }
    
    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// GET REPORTS BY TYPE (Staff can only see their classroom reports)
// ============================================================================
exports.getReportsByType = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const { type } = req.params;

    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, tenantId);

    const reports = await Report.find({ 
      tenantId, 
      type,
      classId: staffClassroomId
    });

    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// UPDATE STATUS (Staff can only update their classroom reports)
// ============================================================================
exports.updateStatus = async (req, res, next) => {
  try {
    const { status, fileUrl } = req.body;
    
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);

    const report = await Report.findOneAndUpdate(
      { 
        _id: req.params.id,
        tenantId: req.tenantId,
        classId: staffClassroomId
      },
      { status, fileUrl },
      { new: true }
    );

    if (!report) {
      return next(new ApiError(404, "Report not found or you don't have access"));
    }

    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// DOWNLOAD REPORT (Staff can only download their classroom reports)
// ============================================================================
exports.downloadReport = async (req, res, next) => {
  try {
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    const report = await Report.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
      classId: staffClassroomId
    });

    if (!report || !report.fileUrl) {
      return next(new ApiError(404, "File not found or you don't have access"));
    }

    return res.redirect(report.fileUrl);
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// DELETE REPORT (Staff can only delete their classroom reports)
// ============================================================================
exports.deleteReport = async (req, res, next) => {
  try {
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    const report = await Report.findOneAndDelete({
      _id: req.params.id,
      tenantId: req.tenantId,
      classId: staffClassroomId
    });

    if (!report) {
      return next(new ApiError(404, "Report not found or you don't have access"));
    }

    res.json({ success: true, message: "Report deleted" });
  } catch (err) {
    next(err);
  }
};