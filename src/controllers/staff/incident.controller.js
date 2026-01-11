const IncidentReport = require('../../models/Incident');
// const { nanoid } = require('nanoid'); // for unique incident numbers

// Create Incident
exports.createIncident = async (req, res, next) => {
  try {
    const { childId, date, time, type, severity, location, description, injury, witnessedBy, actionTaken, medicalAttention, parentNotification, followUp, photos } = req.body;

    // Generate unique incident number
    const incidentNumber = `INC-1`;

    const incident = await IncidentReport.create({
      tenantId: req.tenantId,
      childId,
      incidentNumber,
      date,
      time,
      type,
      severity,
      location,
      description,
      injury,
      witnessedBy,
      actionTaken,
      medicalAttention,
      parentNotification,
      followUp,
      photos,
      reportedBy: req.user._id
    });

    res.status(201).json({ success: true, data: incident });
  } catch (err) {
    next(err);
  }
};

// Get All Incidents (with filters)
exports.getIncidents = async (req, res, next) => {
  try {
    const { status, childId, search, page = 1, limit = 10 } = req.query;
    const query = { tenantId: req.tenantId };

    if (status) query.status = status;
    if (childId) query.childId = childId;
    if (search) {
      query.$or = [
        { incidentNumber: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { actionTaken: { $regex: search, $options: 'i' } }
      ];
    }

    const incidents = await IncidentReport.find(query)
      .populate('childId', 'profile')
      .populate('reportedBy', 'profile email')
      .populate('reviewedBy', 'profile email')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ date: -1 });

    const count = await IncidentReport.countDocuments(query);

    res.json({
      success: true,
      data: {
        incidents,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        total: count
      }
    });
  } catch (err) {
    next(err);
  }
};

// Get single incident by ID
exports.getIncidentById = async (req, res, next) => {
  try {
    const incident = await IncidentReport.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('childId', 'profile')
      .populate('reportedBy', 'profile email')
      .populate('reviewedBy', 'profile email');

    if (!incident) return res.status(404).json({ success: false, message: 'Incident not found' });

    res.json({ success: true, data: incident });
  } catch (err) {
    next(err);
  }
};

// Update Incident
exports.updateIncident = async (req, res, next) => {
  try {
    const updateData = req.body;

    const incident = await IncidentReport.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      updateData,
      { new: true }
    );

    if (!incident) return res.status(404).json({ success: false, message: 'Incident not found' });

    res.json({ success: true, data: incident });
  } catch (err) {
    next(err);
  }
};

// Delete Incident
exports.deleteIncident = async (req, res, next) => {
  try {
    const incident = await IncidentReport.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });

    if (!incident) return res.status(404).json({ success: false, message: 'Incident not found' });

    res.json({ success: true, message: 'Incident deleted successfully' });
  } catch (err) {
    next(err);
  }
};
