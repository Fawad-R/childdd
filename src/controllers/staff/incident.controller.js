// controllers/staff/incident.controller.js
const IncidentReport = require("../../models/Incident");
const Child = require("../../models/Child");
const StaffProfile = require("../../models/Staff");
const ApiError = require("../../utils/ApiError");
const { nanoid } = require("nanoid");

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
const verifyChildAccess = async (childId, staffClassroomId, tenantId) => {
  const child = await Child.findOne({
    _id: childId,
    tenantId,
    'classroom.current': staffClassroomId,
    status: 'active'
  }).populate('parents.userId', 'email profile.firstName profile.lastName');
  
  if (!child) {
    throw new ApiError(404, 'Child not found in your classroom or not active');
  }
  
  return child;
};

// ============================================================================
// CREATE INCIDENT REPORT (Staff can only create for their classroom children)
// ============================================================================
exports.createIncident = async (req, res, next) => {
  try {
    const {
      childId,
      date,
      time,
      description,
      action_taken,
      type = "other",
      severity = "minor",
      location = "Classroom"
    } = req.body;

    // 1️⃣ Validate required fields
    if (!childId || !date || !time || !description || !action_taken) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields: childId, date, time, description, action_taken"
      });
    }

    // 2️⃣ Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);

    // 3️⃣ Verify child belongs to staff's classroom
    const child = await verifyChildAccess(childId, staffClassroomId, req.tenantId);

    // 4️⃣ Generate unique incident number
    const lastIncident = await IncidentReport.findOne(
      { tenantId: req.tenantId },
      {},
      { sort: { createdAt: -1 } }
    );
    
    let nextNumber = 1;
    if (lastIncident?.incidentNumber) {
      const lastNum = parseInt(lastIncident.incidentNumber.split("-")[1]);
      nextNumber = lastNum + 1;
    }
    // const incidentNumber = `INC-${String(nextNumber).padStart(6, "0")}`;
    const incidentNumber = `INC-${nanoid(6).toUpperCase()}`;


   // 5️⃣ Parse date + time together (FIX)
let incidentDate;
try {
  let formattedDate;

  if (date.includes('-')) {
    const parts = date.split('-');

    if (parts[0].length === 4) {
      // YYYY-MM-DD
      formattedDate = date;
    } else {
      // MM-DD-YYYY → convert
      const [month, day, year] = parts;
      formattedDate = `${year}-${month}-${day}`;
    }
  } else {
    throw new Error("Invalid date format");
  }

  // ✅ IMPORTANT: combine date + time
  incidentDate = new Date(`${formattedDate}T${time}:00`);

  if (isNaN(incidentDate.getTime())) {
    throw new Error("Invalid datetime");
  }

} catch (err) {
  return res.status(400).json({
    success: false,
    message: "Invalid date/time format"
  });
}

    // 6️⃣ Validate enum values
    const validTypes = ['injury', 'illness', 'behavioral', 'accident', 'allergy', 'medication', 'other'];
    const validSeverities = ['minor', 'moderate', 'severe', 'critical'];
    
    if (!validTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        message: `Invalid type. Must be one of: ${validTypes.join(', ')}`
      });
    }
    
    if (!validSeverities.includes(severity)) {
      return res.status(400).json({
        success: false,
        message: `Invalid severity. Must be one of: ${validSeverities.join(', ')}`
      });
    }

    // 7️⃣ Create incident
    const incident = await IncidentReport.create({
      tenantId: req.tenantId,
      childId: child._id,
      incidentNumber,
      date: incidentDate,
      time,
      type,
      severity,
      location,
      description,
      actionTaken: action_taken,
      reportedBy: req.user._id,
      status: 'open'
    });

    // 8️⃣ Populate for response
    await incident.populate([
      { 
        path: 'childId', 
        select: 'profile.firstName profile.lastName profile.avatar enrollment.enrollmentId' 
      },
      { 
        path: 'reportedBy', 
        select: 'profile.firstName profile.lastName email' 
      }
    ]);

    res.status(201).json({
      success: true,
      data: incident,
      message: `Incident report ${incidentNumber} created for ${child.fullName}`
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// GET ALL INCIDENTS (Staff can only see their classroom's incidents)
// ============================================================================
exports.getAllIncidents = async (req, res, next) => {
  try {
    const { status, childId, type, severity, startDate, endDate, page = 1, limit = 50 } = req.query;
    
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    // Get all children in staff's classroom
    const childrenInClassroom = await Child.find({
      tenantId: req.tenantId,
      'classroom.current': staffClassroomId
    }).select('_id');
    
    const classroomChildIds = childrenInClassroom.map(c => c._id);
    
    const filter = { 
      tenantId: req.tenantId,
      childId: { $in: classroomChildIds } // ✅ Only incidents for classroom children
    };

    // Apply additional filters
    if (status) filter.status = status;
    if (childId) {
      // Verify the requested childId is in staff's classroom
      if (!classroomChildIds.some(id => id.toString() === childId)) {
        return res.status(403).json({
          success: false,
          message: "You don't have access to this child's incidents"
        });
      }
      filter.childId = childId;
    }
    if (type) filter.type = type;
    if (severity) filter.severity = severity;
    
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    const skip = (page - 1) * limit;

    const [incidents, total] = await Promise.all([
      IncidentReport.find(filter)
        .populate('childId', 'profile.firstName profile.lastName profile.avatar enrollment.enrollmentId')
        .populate('reportedBy', 'profile.firstName profile.lastName')
        .populate('reviewedBy', 'profile.firstName profile.lastName')
        .sort({ date: -1, createdAt: -1 })
        .limit(parseInt(limit))
        .skip(skip),
      IncidentReport.countDocuments(filter)
    ]);

    res.status(200).json({
      success: true,
      count: incidents.length,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      data: incidents
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// GET INCIDENTS BY CHILD (Staff can only access their classroom children)
// ============================================================================
exports.getIncidentsByChild = async (req, res, next) => {
  try {
    const { childId } = req.params;
    
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    // Verify child is in staff's classroom
    const child = await Child.findOne({
      _id: childId,
      tenantId: req.tenantId,
      'classroom.current': staffClassroomId
    });

    if (!child) {
      return res.status(403).json({
        success: false,
        message: "You don't have access to this child's records"
      });
    }

    const incidents = await IncidentReport.find({
      tenantId: req.tenantId,
      childId: childId
    })
      .populate('reportedBy', 'profile.firstName profile.lastName')
      .populate('witnessedBy', 'profile.firstName profile.lastName')
      .populate('reviewedBy', 'profile.firstName profile.lastName')
      .sort({ date: -1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: incidents.length,
      data: incidents
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// GET SINGLE INCIDENT BY ID (Staff can only access their classroom incidents)
// ============================================================================
exports.getIncidentById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);
    
    const incident = await IncidentReport.findOne({
      _id: id,
      tenantId: req.tenantId
    })
      .populate('childId', 'profile enrollment classroom')
      .populate('reportedBy', 'profile')
      .populate('witnessedBy', 'profile')
      .populate('reviewedBy', 'profile')
      .populate('parentNotification.notifiedBy', 'profile');

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: "Incident report not found"
      });
    }

    // Verify the incident's child is in staff's classroom
    if (incident.childId.classroom?.current?.toString() !== staffClassroomId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You don't have access to this incident report"
      });
    }

    res.status(200).json({
      success: true,
      data: incident
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// UPDATE INCIDENT (Staff can only update their classroom incidents)
// ============================================================================
exports.updateIncident = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);

    // Find incident and verify access
    const existingIncident = await IncidentReport.findOne({
      _id: id,
      tenantId: req.tenantId
    }).populate('childId', 'classroom');

    if (!existingIncident) {
      return res.status(404).json({
        success: false,
        message: "Incident report not found"
      });
    }

    // Verify the incident's child is in staff's classroom
    if (existingIncident.childId.classroom?.current?.toString() !== staffClassroomId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You don't have access to update this incident report"
      });
    }

    // Don't allow changing critical fields
    delete updates.tenantId;
    delete updates.childId;
    delete updates.incidentNumber;

    const incident = await IncidentReport.findByIdAndUpdate(
      id,
      updates,
      { new: true, runValidators: true }
    )
      .populate('childId', 'profile enrollment')
      .populate('reportedBy', 'profile');

    res.status(200).json({
      success: true,
      data: incident,
      message: "Incident report updated successfully"
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// DELETE INCIDENT (Staff can only delete their classroom incidents)
// ============================================================================
exports.deleteIncident = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, req.tenantId);

    // Find incident and verify access
    const incident = await IncidentReport.findOne({
      _id: id,
      tenantId: req.tenantId
    }).populate('childId', 'classroom');

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: "Incident report not found"
      });
    }

    // Verify the incident's child is in staff's classroom
    if (incident.childId.classroom?.current?.toString() !== staffClassroomId.toString()) {
      return res.status(403).json({
        success: false,
        message: "You don't have access to delete this incident report"
      });
    }

    await IncidentReport.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: "Incident report deleted successfully"
    });
  } catch (err) {
    next(err);
  }
};