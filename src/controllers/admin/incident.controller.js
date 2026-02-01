const IncidentReport = require("../../models/Incident");


// Admin - Fetch all incidents for a tenant
exports.getAllIncidents = async (req, res, next) => {
  try {
    const {
      status,
      childId,
      type,
      severity,
      startDate,
      endDate,
      page = 1,
      limit = 50
    } = req.query;

    const filter = {
      tenantId: req.tenantId // ✅ Admin can see all tenant incidents
    };

    // Optional filters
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
        .populate(
          "childId",
          "profile.firstName profile.lastName profile.avatar enrollment.enrollmentId classroom.current"
        )
        .populate("reportedBy", "profile.firstName profile.lastName role")
        .populate("reviewedBy", "profile.firstName profile.lastName role")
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
