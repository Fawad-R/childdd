
// // ============================================================================
// // ACTIVITY SERVICE
// // ============================================================================

// // services/activity.service.js
// const { ActivityLog } = require('../models/Activity');
// const { Child } = require('../models/Child');
// const emailService = require('./email.service');

// class ActivityService {
//   async createDailyLog(childId, logData, recordedBy) {
//     const child = await Child.findById(childId);
    
//     const log = await ActivityLog.create({
//       tenantId: child.tenantId,
//       childId,
//       date: new Date(),
//       ...logData,
//       recordedBy
//     });
    
//     return log;
//   }
  
//   async sendDailyReportToParents(childId) {
//     const child = await Child.findById(childId).populate('parents.userId');
//     const today = new Date();
//     today.setHours(0, 0, 0, 0);
    
//     const log = await ActivityLog.findOne({
//       childId,
//       date: { $gte: today }
//     });
    
//     if (!log) return;
    
//     const reportData = {
//       childName: child.fullName,
//       date: today.toLocaleDateString(),
//       meals: log.meals,
//       naps: log.naps,
//       mood: log.mood.overall,
//       activities: log.activities
//     };
    
//     // Send to all parents
//     for (const parent of child.parents) {
//       if (parent.userId.preferences.notifications.email) {
//         await emailService.sendDailyReport(
//           parent.userId.email,
//           reportData
//         );
//       }
//     }
//   }
// }

// module.exports = new ActivityService();

// module.exports = {
//   authService: require('./auth.service'),
//   billingService: require('./billing.service'),
//   emailService: require('./email.service'),
//   notificationService: require('./notification.service'),
//   activityService: require('./activity.service')
// };