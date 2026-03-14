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

// controllers/compliance.controller.js

exports.getTenantCompliance = async (req, res, next) => {
  try {
    const tenants = await ComplianceService.getTenantComplianceList();

    res.status(200).json({
      success: true,
      /**
       * meta.criteria documents exactly what each standard checks,
       * so UI compliance cards can display the source of every status.
       */
      meta: {
        criteria: {
          hipaa: {
            label: 'HIPAA',
            description:
              'Health Insurance Portability and Accountability Act — ' +
              'requires encryption, access controls, audit logging, and automatic backups.',
            source: 'tenant.settings + AuditLog (last 90 days)',
          },
          coppa: {
            label: 'COPPA',
            description:
              "Children's Online Privacy Protection Act — " +
              'requires parental consent, data minimization, encryption, and a published privacy policy.',
            source: 'tenant.settings + tenant.privacyPolicyUrl',
          },
        },
      },
      data: tenants,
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