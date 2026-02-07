// controllers/compliance.controller.js
const ComplianceService = require('../../services/compliance.service');
const AuditLog = require('../../models/AuditLog');
const ApiError = require('../../utils/ApiError');

exports.getComplianceStats = async (req, res, next) => {
  try {
    const stats = await ComplianceService.getComplianceStats();
    
    res.status(200).json({
      success: true,
      data: stats
    });
  } catch (err) {
    next(new ApiError(500, err.message));
  }
};

exports.getTenantCompliance = async (req, res, next) => {
  try {
    const tenants = await ComplianceService.getTenantComplianceList();
    
    res.status(200).json({
      success: true,
      data: tenants
    });
  } catch (err) {
    next(new ApiError(500, err.message));
  }
};

exports.getRecentAuditLogs = async (req, res, next) => {
  try {
    const { limit = 10 } = req.query;
    
    const logs = await AuditLog.find()
      .populate('user', 'name email')
      .populate('tenantId', 'name')
      .sort({ createdAt: -1 })
      .limit(Number(limit));
    
    // Format for frontend
    const formattedLogs = logs.map(log => ({
      title: `${log.action.charAt(0).toUpperCase() + log.action.slice(1)} ${log.entity}`,
      description: log.description || `${log.user?.name || 'Unknown user'} ${log.action}ed ${log.entity}`,
      time: ComplianceService.getTimeAgo(log.createdAt),
      severity: log.severity === 'critical' ? 'Warning' : 'Info',
      tenantName: log.tenantId?.name
    }));
    
    res.status(200).json({
      success: true,
      data: formattedLogs
    });
  } catch (err) {
    next(new ApiError(500, err.message));
  }
};