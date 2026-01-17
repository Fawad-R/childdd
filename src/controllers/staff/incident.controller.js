const IncidentReport = require("../../models/Incident");
const Child = require("../../models/Child");

// ============================================================================
// CREATE INCIDENT REPORT (Simplified with childId from dropdown)
// ============================================================================
exports.createIncident = async (req, res, next) => {
  try {
    const {
      childId,  // ✅ From dropdown selection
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

    // 2️⃣ Verify child exists and belongs to this tenant
    const child = await Child.findOne({
      _id: childId,
      tenantId: req.tenantId,
      status: 'active'
    }).populate('parents.userId', 'email profile.firstName profile.lastName');

    if (!child) {
      return res.status(404).json({
        success: false,
        message: "Child not found or not active"
      });
    }

    // 3️⃣ Generate unique incident number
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

    const incidentNumber = `INC-${String(nextNumber).padStart(6, "0")}`;

    // 4️⃣ Parse date (handles MM-DD-YYYY format)
    let incidentDate;
    try {
      if (date.includes('-')) {
        const parts = date.split('-');
        if (parts[0].length === 4) {
          // YYYY-MM-DD format
          incidentDate = new Date(date);
        } else {
          // MM-DD-YYYY format
          const [month, day, year] = parts.map(Number);
          incidentDate = new Date(year, month - 1, day);
        }
      } else {
        incidentDate = new Date(date);
      }
      
      if (isNaN(incidentDate.getTime())) {
        throw new Error("Invalid date");
      }
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: "Invalid date format. Use MM-DD-YYYY or YYYY-MM-DD"
      });
    }

    // 5️⃣ Validate enum values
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

    // 6️⃣ Create incident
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

    // 7️⃣ Populate for response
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
// GET INCIDENTS BY CHILD (For parents)
// ============================================================================
exports.getIncidentsByChild = async (req, res, next) => {
  try {
    const { childId } = req.params;

    // Verify parent has access to this child
    const child = await Child.findOne({
      _id: childId,
      tenantId: req.tenantId,
      'parents.userId': req.user._id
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
// GET MY CHILDREN'S INCIDENTS (Parent Dashboard)
// ============================================================================
exports.getMyChildrenIncidents = async (req, res, next) => {
  try {
    // Find all children belonging to this parent
    const children = await Child.find({
      tenantId: req.tenantId,
      'parents.userId': req.user._id
    }).select('_id');

    if (children.length === 0) {
      return res.status(200).json({
        success: true,
        data: [],
        message: "No children found"
      });
    }

    const childIds = children.map(c => c._id);

    // Get all incidents for these children
    const incidents = await IncidentReport.find({
      tenantId: req.tenantId,
      childId: { $in: childIds }
    })
      .populate('childId', 'profile.firstName profile.lastName profile.avatar enrollment.enrollmentId')
      .populate('reportedBy', 'profile.firstName profile.lastName')
      .sort({ date: -1, createdAt: -1 })
      .limit(100);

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
// GET ALL INCIDENTS (For staff/admin with filters)
// ============================================================================
exports.getAllIncidents = async (req, res, next) => {
  try {
    const { status, childId, type, severity, startDate, endDate, page = 1, limit = 50 } = req.query;

    const filter = { tenantId: req.tenantId };

    // Apply filters
    if (status) filter.status = status;
    if (childId) filter.childId = childId;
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
// GET SINGLE INCIDENT BY ID
// ============================================================================
exports.getIncidentById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const incident = await IncidentReport.findOne({
      _id: id,
      tenantId: req.tenantId
    })
      .populate('childId', 'profile enrollment')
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

    res.status(200).json({
      success: true,
      data: incident
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// UPDATE INCIDENT
// ============================================================================
exports.updateIncident = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // Don't allow changing tenantId or childId
    delete updates.tenantId;
    delete updates.childId;
    delete updates.incidentNumber;

    const incident = await IncidentReport.findOneAndUpdate(
      { _id: id, tenantId: req.tenantId },
      updates,
      { new: true, runValidators: true }
    )
      .populate('childId', 'profile enrollment')
      .populate('reportedBy', 'profile');

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: "Incident report not found"
      });
    }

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
// DELETE INCIDENT
// ============================================================================
exports.deleteIncident = async (req, res, next) => {
  try {
    const { id } = req.params;

    const incident = await IncidentReport.findOneAndDelete({
      _id: id,
      tenantId: req.tenantId
    });

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: "Incident report not found"
      });
    }

    res.status(200).json({
      success: true,
      message: "Incident report deleted successfully"
    });
  } catch (err) {
    next(err);
  }
};