// services/dashboard.service.js
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Child = require('../models/Child');
const Invoice = require('../models/TenantBilling');
const ErrorLog = require('../models/ErrorLog');

class DashboardService {
  
  /**
   * Get super admin dashboard stats
   */
  static async getSuperAdminStats() {
    const [
      totalDaycares,
      pendingApprovals,
      totalStaff,
      totalChildren,
      billingAlerts,
      systemHealth
    ] = await Promise.all([
      this.getTotalDaycares(),
      this.getPendingApprovals(),
      this.getTotalStaff(),
      this.getTotalChildren(),
      this.getBillingAlerts(),
      this.getSystemHealth()
    ]);
    
    return {
      totalDaycares,
      pendingApprovals,
      totalStaff,
      totalChildren,
      billingAlerts,
      systemHealth
    };
  }
  
  /**
   * Get total active daycares
   */
  static async getTotalDaycares() {
    return await Tenant.countDocuments({ status: 'active' });
  }
  
  /**
   * Get pending approvals
   */
  static async getPendingApprovals() {
    return await Tenant.countDocuments({ 
      approvalStatus: 'pending' 
    });
  }
  
  /**
   * Get total staff across all daycares
   */
  static async getTotalStaff() {
    return await User.countDocuments({ 
      role: { $in: ['admin', 'staff'] } 
    });
  }
  
  /**
   * Get total children enrolled
   */
  static async getTotalChildren() {
    return await Child.countDocuments({ status: 'active' });
  }
  
  /**
   * Get billing alerts (unpaid/overdue invoices)
   */
  static async getBillingAlerts() {
    const now = new Date();
    
    return await Invoice.countDocuments({
      status: 'pending',
      dueDate: { $lt: now }
    });
  }
  
  /**
   * Get system health status
   */
  static async getSystemHealth() {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    const criticalErrors = await ErrorLog.countDocuments({
      severity: { $in: ['critical', 'high'] },
      resolved: false,
      createdAt: { $gte: yesterday }
    });
    
    return {
      status: criticalErrors === 0 ? 'active' : 'warning',
      message: criticalErrors === 0 
        ? 'All systems operational' 
        : `${criticalErrors} critical issues detected`,
      criticalErrors
    };
  }
  
  /**
   * Get monthly revenue trend (last 12 months)
   * ✅ FIXED: Uses billingPeriod.year and billingPeriod.month
   */
  static async getMonthlyRevenue() {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth() + 1; // 1-12
    
    // Calculate 12 months ago
    let startYear = currentYear;
    let startMonth = currentMonth - 11;
    
    if (startMonth <= 0) {
      startMonth += 12;
      startYear -= 1;
    }
    
    // ✅ FIXED: Query using billingPeriod fields
    const revenue = await Invoice.aggregate([
      {
        $match: {
          status: 'paid',
          $or: [
            { 'billingPeriod.year': { $gt: startYear } },
            {
              'billingPeriod.year': startYear,
              'billingPeriod.month': { $gte: startMonth }
            }
          ]
        }
      },
      {
        $group: {
          _id: {
            year: '$billingPeriod.year',
            month: '$billingPeriod.month'
          },
          total: { $sum: '$total' }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1 }
      }
    ]);
    
    console.log('revenue >>> ', revenue);
    
    // ✅ Build 12-month array with proper data
    const monthlyData = [];
    
    for (let i = 11; i >= 0; i--) {
      let targetYear = currentYear;
      let targetMonth = currentMonth - i;
      
      if (targetMonth <= 0) {
        targetMonth += 12;
        targetYear -= 1;
      }
      
      const matchingRevenue = revenue.find(
        item => item._id.year === targetYear && item._id.month === targetMonth
      );
      
      monthlyData.push({
        month: `${targetYear}-${String(targetMonth).padStart(2, '0')}`,
        year: targetYear,
        monthNum: targetMonth,
        revenue: matchingRevenue ? matchingRevenue.total : 0
      });
    }
    
    return monthlyData;
  }
  
  /**
   * Get daycare growth trend (last 12 months)
   */
  static async getDaycareGrowth() {
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
    twelveMonthsAgo.setDate(1);
    twelveMonthsAgo.setHours(0, 0, 0, 0);
    
    const growth = await Tenant.aggregate([
      {
        $match: {
          createdAt: { $lte: new Date() }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1 }
      }
    ]);
    
    const tenantsBeforeWindow = await Tenant.countDocuments({
      createdAt: { $lt: twelveMonthsAgo }
    });
    
    let cumulativeCount = tenantsBeforeWindow;
    const monthlyData = [];
    const currentDate = new Date();
    
    for (let i = 11; i >= 0; i--) {
      const targetDate = new Date(currentDate);
      targetDate.setMonth(currentDate.getMonth() - i);
      
      const year = targetDate.getFullYear();
      const month = targetDate.getMonth() + 1;
      
      const monthData = growth.find(
        g => g._id.year === year && g._id.month === month
      );
      
      if (monthData) {
        cumulativeCount += monthData.count;
      }
      
      monthlyData.push({
        month: `${year}-${String(month).padStart(2, '0')}`,
        count: cumulativeCount
      });
    }
    
    return monthlyData;
  }
}

module.exports = DashboardService;