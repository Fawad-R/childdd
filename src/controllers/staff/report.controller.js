// reportController.js - Updated CREATE with report generation logic

const Report = require("../../models/Report");
const Attendance = require("../../models/Attendance");
const ActivityLog = require("../../models/Activity");
const Child = require("../../models/Child");
const Classroom = require("../../models/Classroom");
const ApiError = require("../../utils/ApiError");
const {
  getAttendanceReportData
} = require("../../controllers/staff/attendance.controller");

const {
  getActivityReportData
} = require("../../controllers/staff/activity.controller");

// Helper function to generate attendance report data
const generateAttendanceData = async (tenantId, filters, dateRange) => {
  const { childIds, classroomIds } = filters;
  
  // Build query
  const query = {
    tenantId,
    date: {
      $gte: new Date(dateRange.startDate),
      $lte: new Date(dateRange.endDate)
    }
  };

  // If specific children selected
  if (childIds && childIds.length > 0) {
    query.childId = { $in: childIds };
  } 
  // If classrooms selected, find children in those classrooms
  else if (classroomIds && classroomIds.length > 0) {
    const childrenInClassrooms = await Child.find({
      tenantId,
      "classroom.current": { $in: classroomIds }
    }).select("_id");
    
    query.childId = { $in: childrenInClassrooms.map(c => c._id) };
  }

  // Fetch attendance records
  const attendance = await Attendance.find(query)
    .populate({
      path: "childId",
      select: "profile.firstName profile.lastName classroom.current",
      populate: {
        path: "classroom.current",
        select: "name"
      }
    })
    .sort({ date: -1 });

  // Calculate statistics
  const stats = {
    totalRecords: attendance.length,
    present: attendance.filter(a => a.status === "present").length,
    absent: attendance.filter(a => a.status === "absent").length,
    late: attendance.filter(a => a.status === "late").length,
    excused: attendance.filter(a => a.status === "excused").length,
  };

  return {
    attendance,
    stats,
    summary: {
      attendanceRate: stats.totalRecords > 0 
        ? ((stats.present / stats.totalRecords) * 100).toFixed(2) + "%" 
        : "0%"
    }
  };
};

// Helper function to generate activity report data
const generateActivityData = async (tenantId, filters, dateRange) => {
  const { childIds, classroomIds } = filters;
  
  // Build query
  const query = {
    tenantId,
    date: {
      $gte: new Date(dateRange.startDate),
      $lte: new Date(dateRange.endDate)
    }
  };

  // If specific children selected
  if (childIds && childIds.length > 0) {
    query.childId = { $in: childIds };
  } 
  // If classrooms selected, find children in those classrooms
  else if (classroomIds && classroomIds.length > 0) {
    const childrenInClassrooms = await Child.find({
      tenantId,
      "classroom.current": { $in: classroomIds }
    }).select("_id");
    
    query.childId = { $in: childrenInClassrooms.map(c => c._id) };
  }

  // Fetch activity logs
  const activities = await ActivityLog.find(query)
    .populate({
      path: "childId",
      select: "profile.firstName profile.lastName classroom.current",
      populate: {
        path: "classroom.current",
        select: "name"
      }
    })
    .populate("recordedBy", "firstName lastName")
    .sort({ date: -1 });

  // Calculate statistics
  const stats = {
    totalLogs: activities.length,
    totalMeals: activities.reduce((sum, log) => sum + (log.meals?.length || 0), 0),
    totalNaps: activities.reduce((sum, log) => sum + (log.naps?.length || 0), 0),
    totalActivities: activities.reduce((sum, log) => sum + (log.activities?.length || 0), 0),
    totalDiaperChanges: activities.reduce((sum, log) => sum + (log.diaperChanges?.length || 0), 0),
  };

  return {
    activities,
    stats,
    summary: {
      averageActivitiesPerDay: (stats.totalActivities / activities.length || 0).toFixed(1),
      averageMealsPerDay: (stats.totalMeals / activities.length || 0).toFixed(1),
    }
  };
};



// CREATE REPORT (Updated)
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

    const tenantId = req.user.tenantId;
    const generatedBy = req.user._id;

    // ---------------- VALIDATION ----------------
    if (!type) throw new ApiError(400, "Report type is required");
    if (!childId) throw new ApiError(400, "Child is required");
    if (!classId) throw new ApiError(400, "Class is required");
    if (!dateRange?.startDate || !dateRange?.endDate)
      throw new ApiError(400, "Date range is required");

    // ---------------- VERIFY CHILD ----------------
    const child = await Child.findOne({
      _id: childId,
      tenantId
    }).populate("classroom.current", "name");

    if (!child) throw new ApiError(404, "Child not found");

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

      // ✅ persisted fields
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


// GET REPORT BY ID (Updated to include formatted data)
exports.getReportById = async (req, res, next) => {
  try {
    const tenantId = req.user?.tenantId;
    
    const report = await Report.findOne({
      _id: req.params.id,
      tenantId
    });
    
    if (!report) return next(new ApiError(404, "Report not found"));
    
    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
};

// Other methods remain the same...
// GET ALL (tenant scoped)
exports.getReports = async (req, res, next) => {
  try {
    const tenantId = req.user?.tenantId;

    const reports = await Report.find({ tenantId }).sort({ createdAt: -1 });

    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
};

// Controller to get all reports by childId
exports.getReportsByChild = async (req, res, next) => {
  try {
    const tenantId = req.user?.tenantId;   // Ensure tenant scoping
    const  childId  = req.params.id;        // Get childId from request params

    if (!childId) {
      return res.status(400).json({ success: false, message: "childId is required" });
    }

    // Find reports for the child within the tenant
    const reports = await Report.find({ tenantId, childId }).sort({ createdAt: -1 });

    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
};


// GET ONE

// UPDATE STATUS
exports.updateStatus = async (req, res, next) => {
  try {
    const { status, fileUrl } = req.body;

    const report = await Report.findByIdAndUpdate(
      req.params.id,
      { status, fileUrl },
      { new: true }
    );

    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
};

// DOWNLOAD FILE (if fileUrl stored)
exports.downloadReport = async (req, res, next) => {
  try {
    const report = await Report.findById(req.params.id);
    if (!report || !report.fileUrl)
      return next(new ApiError(404, "File not found"));

    // direct redirect for now
    return res.redirect(report.fileUrl);
  } catch (err) {
    next(err);
  }
};

exports.deleteReport = async (req, res, next) => {
  try {
    await Report.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: "Report deleted" });
  } catch (err) {
    next(err);
  }
};

// FILTERS
exports.getReportsByType = async (req, res, next) => {
  try {
    const tenantId = req.user?.tenantId;
    const { type } = req.params;

    const reports = await Report.find({ tenantId, type });

    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
};

