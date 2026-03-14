// services/compliance.service.js
const Tenant = require('../models/Tenant');
const AuditLog = require('../models/AuditLog');

class ComplianceService {

  // Check if tenant meets HIPAA requirements
  static async checkHIPAACompliance(tenantId) {
    const tenant = await Tenant.findById(tenantId);

    const requirements = {
      hasEncryption: {
        label: 'Data Encryption',
        description: 'All stored data must be encrypted at rest',
        passed: tenant.settings?.encryption === true,
      },
      hasAccessControl: {
        label: 'Access Control',
        description: 'Role-based access controls must be configured',
        passed: tenant.settings?.accessControl === true,
      },
      hasAuditLog: {
        label: 'Audit Logs (Last 90 Days)',
        description: 'At least one audit event must exist within the past 90 days',
        passed: await this.hasRecentAudits(tenantId, 90),
      },
      hasBackup: {
        label: 'Automatic Backups',
        description: 'Automated data backups must be enabled',
        passed: tenant.settings?.automaticBackup === true,
      },
    };

    const isCompliant = Object.values(requirements).every((r) => r.passed === true);

    return { isCompliant, requirements };
  }

  // Check COPPA compliance
  static async checkCOPPACompliance(tenantId) {
    const tenant = await Tenant.findById(tenantId);

    const requirements = {
      hasParentalConsent: {
        label: 'Parental Consent Collection',
        description: 'Verified parental consent must be obtained before collecting data from children',
        passed: tenant.settings?.parentalConsentRequired === true,
      },
      hasDataMinimization: {
        label: 'Data Minimization',
        description: 'Only the minimum data necessary for the service may be collected',
        passed: tenant.settings?.dataMinimization === true,
      },
      hasSecureStorage: {
        label: 'Secure Storage (Encryption)',
        description: 'All collected data must be encrypted at rest',
        passed: tenant.settings?.encryption === true,
      },
      hasPrivacyPolicy: {
        label: 'Privacy Policy Published',
        description: 'A publicly accessible privacy policy URL must be on record',
        passed: tenant.privacyPolicyUrl !== null,
      },
    };

    const isCompliant = Object.values(requirements).every((r) => r.passed === true);

    return { isCompliant, requirements };
  }

  // Check if audits exist
  static async hasRecentAudits(tenantId, days = 90) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const count = await AuditLog.countDocuments({
      tenantId,
      createdAt: { $gte: cutoffDate },
    });

    return count > 0;
  }

  // Get compliance stats for dashboard
  static async getComplianceStats() {
    const tenants = await Tenant.find();

    let hipaaCompliant = 0;
    let coppaCompliant = 0;
    let pendingReview = 0;
    let violations = 0;

    for (const tenant of tenants) {
      const hipaa = await this.checkHIPAACompliance(tenant._id);
      const coppa = await this.checkCOPPACompliance(tenant._id);

      if (hipaa.isCompliant) hipaaCompliant++;
      if (coppa.isCompliant) coppaCompliant++;

      // Check for violations (critical audit logs in last 7 days)
      const recentViolations = await AuditLog.countDocuments({
        tenantId: tenant._id,
        severity: 'critical',
        createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      });

      violations += recentViolations;

      // Pending if not compliant but no critical violations
      if ((!hipaa.isCompliant || !coppa.isCompliant) && recentViolations === 0) {
        pendingReview++;
      }
    }

    return {
      hipaaCompliant,
      coppaCompliant,
      pendingReview,
      violations,
    };
  }

  // Get tenant compliance details — now includes per-requirement breakdown
  static async getTenantComplianceList() {
    const tenants = await Tenant.find().select('name domain');

    const complianceList = await Promise.all(
      tenants.map(async (tenant) => {
        const hipaa = await this.checkHIPAACompliance(tenant._id);
        const coppa = await this.checkCOPPACompliance(tenant._id);

        // Get last audit date
        const lastAudit = await AuditLog.findOne({ tenantId: tenant._id })
          .sort({ createdAt: -1 })
          .select('createdAt');

        return {
          id: tenant._id,
          name: tenant.name,
          hipaa: {
            isCompliant: hipaa.isCompliant,
            // Flatten to an array so the UI can render each criterion clearly
            requirements: Object.entries(hipaa.requirements).map(([key, val]) => ({
              key,
              label: val.label,
              description: val.description,
              passed: val.passed,
            })),
          },
          coppa: {
            isCompliant: coppa.isCompliant,
            requirements: Object.entries(coppa.requirements).map(([key, val]) => ({
              key,
              label: val.label,
              description: val.description,
              passed: val.passed,
            })),
          },
          lastAudit: lastAudit ? this.getTimeAgo(lastAudit.createdAt) : 'Never',
        };
      })
    );

    return complianceList;
  }

  // Helper to format time ago
  static getTimeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);

    const intervals = {
      year: 31536000,
      month: 2592000,
      week: 604800,
      day: 86400,
      hour: 3600,
      minute: 60,
    };

    for (const [unit, secondsInUnit] of Object.entries(intervals)) {
      const interval = Math.floor(seconds / secondsInUnit);
      if (interval >= 1) {
        return `${interval} ${unit}${interval > 1 ? 's' : ''} ago`;
      }
    }

    return 'Just now';
  }
}

module.exports = ComplianceService;