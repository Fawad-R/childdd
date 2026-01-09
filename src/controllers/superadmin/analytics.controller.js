// controllers/superadmin/analytics.controller.js
exports.getDashboardStats = async (req, res, next) => {
  try {
    const totalTenants = await Tenant.countDocuments();
    const activeTenants = await Tenant.countDocuments({ status: 'active' });
    const pendingApprovals = await Tenant.countDocuments({ approvalStatus: 'pending' });
    
    const totalRevenue = await TenantBilling.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ]);
    
    const pendingBills = await TenantBilling.aggregate([
      { $match: { status: 'pending' } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ]);
    
    res.json({
      success: true,
      data: {
        totalTenants,
        activeTenants,
        pendingApprovals,
        totalRevenue: totalRevenue[0]?.total || 0,
        pendingBills: pendingBills[0]?.total || 0
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getRevenueAnalytics = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    
    const revenueData = await TenantBilling.aggregate([
      {
        $match: {
          status: 'paid',
          paidAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          }
        }
      },
      {
        $group: {
          _id: {
            year: '$billingPeriod.year',
            month: '$billingPeriod.month'
          },
          revenue: { $sum: '$total' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);
    
    res.json({
      success: true,
      data: revenueData
    });
  } catch (error) {
    next(error);
  }
};

exports.getTenantGrowth = async (req, res, next) => {
  try {
    const growthData = await Tenant.aggregate([
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);
    
    res.json({
      success: true,
      data: growthData
    });
  } catch (error) {
    next(error);
  }
};
