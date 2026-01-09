
// ============================================================================
// 18. SETTINGS MODEL (Tenant-specific settings)
// ============================================================================
const { default: mongoose } = require("mongoose");

const settingsSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    unique: true
  },
  general: {
    daycareHours: {
      openTime: String,
      closeTime: String,
      daysOpen: [String]
    },
    timezone: String,
    language: String,
    dateFormat: String,
    currency: String
  },
  notifications: {
    attendanceReminders: Boolean,
    incidentAlerts: Boolean,
    paymentReminders: Boolean,
    eventReminders: Boolean,
    dailyReportTime: String
  },
  attendance: {
    requireCheckInOut: Boolean,
    lateThreshold: Number,
    allowSelfCheckIn: Boolean,
    requireTemperature: Boolean
  },
  billing: {
    autoGenerateInvoices: Boolean,
    invoiceGenerationDay: Number,
    paymentDueDays: Number,
    lateFeeEnabled: Boolean,
    lateFeeAmount: Number,
    lateFeeGracePeriod: Number
  },
  communication: {
    allowParentMessaging: Boolean,
    requireStaffApproval: Boolean,
    dailyReportsEnabled: Boolean
  },
  security: {
    requireStrongPasswords: Boolean,
    sessionTimeout: Number,
    twoFactorAuth: Boolean,
    ipWhitelist: [String]
  },
  features: {
    mealsTracking: Boolean,
    napTracking: Boolean,
    pottyTracking: Boolean,
    activityLogs: Boolean,
    incidentReports: Boolean,
    messaging: Boolean
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Settings', settingsSchema);
