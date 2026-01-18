const IncidentReport = require("../../models/Incident");
const Child = require("../../models/Child");

// ============================================================================
// CREATE INCIDENT REPORT (Simplified with childId from dropdown)
// ============================================================================
// ============================================================================
// PARENT: GET MY INCIDENTS (All children)
// ============================================================================
exports.parentGetIncidents = async (req, res, next) => {
  try {
    const children = await Child.find({
      tenantId: req.tenantId,
      'parents.userId': req.user._id,
      status: 'active'
    }).select('_id');

    if (children.length === 0) {
      return res.json({ success: true, data: [] });
    }

    const incidents = await IncidentReport.find({
      tenantId: req.tenantId,
      childId: { $in: children.map(c => c._id) }
    })
    .populate('childId', 'profile.firstName profile.lastName profile.avatar')
    .populate('reportedBy', 'profile.firstName profile.lastName')
    .sort({ date: -1, createdAt: -1 });

    res.json({
      success: true,
      count: incidents.length,
      data: incidents
    });

  } catch (err) {
    next(err);
  }
};

// ============================================================================
// PARENT: GET INCIDENTS FOR A CHILD (Validation ensures it's theirs)
// ============================================================================
exports.parentGetIncidentsByChild = async (req, res, next) => {
  try {
    const { childId } = req.params;

    const child = await Child.findOne({
      _id: childId,
      tenantId: req.tenantId,
      'parents.userId': req.user._id
    });

    if (!child) {
      return res.status(403).json({
        success: false,
        message: "Not authorized for this child"
      });
    }

    const incidents = await IncidentReport.find({
      tenantId: req.tenantId,
      childId
    })
    .populate('reportedBy', 'profile')
    .sort({ date: -1 });

    res.json({
      success: true,
      count: incidents.length,
      data: incidents
    });

  } catch (err) {
    next(err);
  }
};

// ============================================================================
// PARENT: GET SINGLE INCIDENT (Read-only + Access Check)
// ============================================================================
exports.parentGetIncidentById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const incident = await IncidentReport.findOne({
      _id: id,
      tenantId: req.tenantId
    })
    .populate('childId', 'parents profile')
    .populate('reportedBy', 'profile');

    if (!incident) {
      return res.status(404).json({ success: false, message: "Incident not found" });
    }

    // verify they are a parent of that child
    const isParent = incident.childId.parents.some(
      p => p.userId.toString() === req.user._id.toString()
    );

    if (!isParent) {
      return res.status(403).json({
        success: false,
        message: "Not authorized for this incident"
      });
    }

    res.json({ success: true, data: incident });

  } catch (err) {
    next(err);
  }
};

