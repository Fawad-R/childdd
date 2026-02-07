// controllers/superadmin/dashboard.controller.js
const DashboardService = require('../../services/dashboard.service');
const ApiError = require('../../utils/ApiError');

/**
 * Get super admin dashboard stats
 */
exports.getDashboardStats = async (req, res, next) => {
  try {
    const stats = await DashboardService.getSuperAdminStats();
    
    res.status(200).json({
      success: true,
      data: stats
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get monthly revenue chart data
 */
exports.getMonthlyRevenue = async (req, res, next) => {
  try {
    const revenue = await DashboardService.getMonthlyRevenue();
    
    res.status(200).json({
      success: true,
      data: revenue
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get daycare growth chart data
 */
exports.getDaycareGrowth = async (req, res, next) => {
  try {
    const growth = await DashboardService.getDaycareGrowth();
    
    res.status(200).json({
      success: true,
      data: growth
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get all dashboard data in one call (RECOMMENDED)
 * This is more efficient - one API call instead of three
 */
exports.getAllDashboardData = async (req, res, next) => {
  try {
    const [stats, revenue, growth] = await Promise.all([
      DashboardService.getSuperAdminStats(),
      DashboardService.getMonthlyRevenue(),
      DashboardService.getDaycareGrowth()
    ]);
    
    res.status(200).json({
      success: true,
      data: {
        stats,
        monthlyRevenue: revenue,
        daycareGrowth: growth
      }
    });
  } catch (err) {
    next(err);
  }
};