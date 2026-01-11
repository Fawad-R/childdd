// controllers/auditLog.controller.js
const AuditLog = require('../../models/AuditLog');
const ApiError = require('../../utils/ApiError');

// CREATE LOG
exports.createAuditLog = async (req, res, next) => {
  try {
    const { tenantId, user, action, entity, entityId, changes, ipAddress, userAgent, description, severity } = req.body;

    if (!user || !action || !entity) {
      return next(new ApiError(400, "user, action and entity fields are required"));
    }

    const auditLog = await AuditLog.create({
      tenantId,
      user,
      action,
      entity,
      entityId,
      changes,
      ipAddress: ipAddress || req.ip,
      userAgent: userAgent || req.headers['user-agent'],
      description,
      severity
    });

    res.status(201).json({
      success: true,
      message: "Audit Log created successfully",
      data: auditLog
    });

  } catch (err) {
    next(new ApiError(500, err.message));
  }
};

// GET LOGS WITH FILTER & PAGINATION
exports.getAuditLogs = async (req, res, next) => {
  try {
    const { tenantId, user, severity, action, from, to, page = 1, limit = 20 } = req.query;

    const filter = {};

    if (tenantId) filter.tenantId = tenantId;
    if (user) filter.user = user;
    if (severity) filter.severity = severity;
    if (action) filter.action = action;

    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = new Date(from);
      if (to) filter.createdAt.$lte = new Date(to);
    }

    const auditLogs = await AuditLog.find(filter)
      .populate('user', 'name email role')
      .populate('tenantId', 'name domain')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await AuditLog.countDocuments(filter);

    res.status(200).json({
      success: true,
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
      data: auditLogs
    });

  } catch (err) {
    next(new ApiError(500, err.message));
  }
};

// GET SINGLE LOG
exports.getAuditLogById = async (req, res, next) => {
  try {
    const log = await AuditLog.findById(req.params.id)
      .populate('user', 'name email')
      .populate('tenantId', 'name domain');

    if (!log) return next(new ApiError(404, "Audit Log not found"));

    res.status(200).json({ success: true, data: log });

  } catch (err) {
    next(new ApiError(500, err.message));
  }
};

// DELETE (Optional for Admin only)
exports.deleteAuditLog = async (req, res, next) => {
  try {
    const log = await AuditLog.findByIdAndDelete(req.params.id);
    if (!log) return next(new ApiError(404, "Audit Log not found"));

    res.status(200).json({ success: true, message: "Audit Log deleted" });

  } catch (err) {
    next(new ApiError(500, err.message));
  }
};
