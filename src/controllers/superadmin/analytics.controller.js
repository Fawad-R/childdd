// controllers/admin/analytics.controller.js
const Tenant = require('../../models/Tenant');
const User = require('../../models/User');
const StaffProfile = require('../../models/Staff');
const TenantBilling = require('../../models/TenantBilling');
const Child = require('../../models/Child'); // Add Child model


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



exports.getPlatformAnalytics = async (req, res) => {
  try {
    const { timeRange = '30d' } = req.query;

    // Calculate date range
    const now = new Date();
    const startDate = new Date();

    switch (timeRange) {
      case '7d':
        startDate.setDate(now.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(now.getDate() - 30);
        break;
      case '90d':
        startDate.setDate(now.getDate() - 90);
        break;
      case '1y':
        startDate.setFullYear(now.getFullYear() - 1);
        break;
      default:
        startDate.setDate(now.getDate() - 30);
    }

    // ============= USER STATISTICS =============
    // Role taxonomy:
    //   superadmin        → platform operator (Solaracare internal) — excluded from tenant user counts
    //   admin / director  → tenant admin (the daycare owner/director who manages their tenant)
    //   staff / teacher / assistant → tenant staff
    //   parent            → tenant parent
    //   children are NOT users — they are records created by tenant admins/staff

    const [
      totalUsers,
      usersByRole,
      newUsersInPeriod,
      usersAtPeriodStart
    ] = await Promise.all([
      // Total active users — excludes superadmin (platform operator, not a tenant user)
      User.countDocuments({
        status: { $ne: 'deleted' },
        role: { $ne: 'superadmin' }
      }),

      // All roles (including superadmin) so we can bucket them correctly
      User.aggregate([
        { $match: { status: { $ne: 'deleted' } } },
        { $group: { _id: '$role', count: { $sum: 1 } } }
      ]),

      // New tenant users created in time period
      User.countDocuments({
        createdAt: { $gte: startDate },
        status: { $ne: 'deleted' },
        role: { $ne: 'superadmin' }
      }),

      // Tenant users that existed before the period started (for growth calculation)
      User.countDocuments({
        createdAt: { $lt: startDate },
        status: { $ne: 'deleted' },
        role: { $ne: 'superadmin' }
      })
    ]);

    // Bucket role counts
    const roleCounts = {
      superAdmins: 0,   // Platform-level (Solaracare internal)
      tenantAdmins: 0,  // Tenant-level admins (daycare directors/owners)
      staff: 0,         // Tenant staff (teachers, assistants)
      parents: 0        // Tenant parents
    };

    usersByRole.forEach(item => {
      switch (item._id) {
        case 'superadmin':
          roleCounts.superAdmins += item.count;
          break;
        case 'admin':
        case 'director':
          roleCounts.tenantAdmins += item.count;
          break;
        case 'staff':
        case 'teacher':
        case 'assistant':
          roleCounts.staff += item.count;
          break;
        case 'parent':
          roleCounts.parents += item.count;
          break;
      }
    });

    // ============= CHILDREN STATISTICS =============
    const [
      totalChildren,
      activeChildren,
      childrenByStatus,
      newChildrenInPeriod,
      childrenAtPeriodStart
    ] = await Promise.all([
      // Total children (all statuses except withdrawn)
      Child.countDocuments({
        'enrollment.status': { $in: ['pending', 'active', 'inactive', 'graduated'] }
      }),

      // Active children only
      Child.countDocuments({
        'enrollment.status': 'active'
      }),

      // Children by enrollment status
      Child.aggregate([
        {
          $match: {
            'enrollment.status': { $in: ['pending', 'active', 'inactive', 'graduated'] }
          }
        },
        { $group: { _id: '$enrollment.status', count: { $sum: 1 } } }
      ]),

      // New children enrolled in time period
      Child.countDocuments({
        'enrollment.enrollmentDate': { $gte: startDate },
        'enrollment.status': { $in: ['pending', 'active', 'inactive', 'graduated'] }
      }),

      // Children enrolled before the period started (for growth calculation)
      Child.countDocuments({
        'enrollment.enrollmentDate': { $lt: startDate },
        'enrollment.status': { $in: ['pending', 'active', 'inactive', 'graduated'] }
      })
    ]);

    // ============= TENANT STATISTICS =============
    const [
      activeTenants,
      inactiveTenants,
      tenantsByStatus,
      newTenantsInPeriod,
      cancelledTenantsInPeriod
    ] = await Promise.all([
      Tenant.countDocuments({ status: 'active' }),
      Tenant.countDocuments({ status: { $in: ['inactive', 'suspended', 'cancelled'] } }),
      Tenant.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),
      Tenant.countDocuments({
        createdAt: { $gte: startDate },
        status: 'active'
      }),
      Tenant.countDocuments({
        status: 'cancelled',
        updatedAt: { $gte: startDate }
      })
    ]);

    // ============= GROWTH & CHURN CALCULATIONS =============

    // User growth rate:
    // Formula: (new users in period / users that existed at period start) × 100
    // "users at period start" = users whose createdAt is before the period start date
    const growthRate = usersAtPeriodStart > 0
      ? ((newUsersInPeriod / usersAtPeriodStart) * 100).toFixed(2)
      : 0;

    // Tenant churn rate:
    // Formula: (cancelled tenants in period / tenants that existed at period start) × 100
    //
    // "tenants at period start" is derived as:
    //   current active tenants
    //   - tenants that joined during the period (not yet active at start)
    //   + tenants that cancelled during the period (no longer active, but were at start)
    //
    // This reconstructs the tenant base as it stood at the beginning of the window,
    // so the churn % reflects how many of those original tenants have since cancelled.
    const tenantsAtPeriodStart = activeTenants - newTenantsInPeriod + cancelledTenantsInPeriod;
    const churnRate = tenantsAtPeriodStart > 0
      ? ((cancelledTenantsInPeriod / tenantsAtPeriodStart) * 100).toFixed(2)
      : 0;

    // Children growth rate:
    // Formula: (new children enrolled in period / children enrolled before period start) × 100
    const childrenGrowthRate = childrenAtPeriodStart > 0
      ? ((newChildrenInPeriod / childrenAtPeriodStart) * 100).toFixed(2)
      : 0;

    // ============= REVENUE STATISTICS =============
    const revenueStats = await TenantBilling.aggregate([
      {
        $match: {
          status: 'paid',
          paidAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$total' },
          count: { $sum: 1 }
        }
      }
    ]);

    const annualRevenue = await TenantBilling.aggregate([
      {
        $match: {
          status: 'paid',
          'billingPeriod.year': now.getFullYear()
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$total' }
        }
      }
    ]);

    // ============= TENANT BREAKDOWN =============
    const tenantBreakdown = await Tenant.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$plan', count: { $sum: 1 } } }
    ]);

    // ============= CHILDREN BY TENANT =============
    const childrenByTenant = await Child.aggregate([
      { $match: { 'enrollment.status': 'active' } },
      { $group: { _id: '$tenantId', count: { $sum: 1 } } },
      {
        $lookup: {
          from: 'tenants',
          localField: '_id',
          foreignField: '_id',
          as: 'tenant'
        }
      },
      { $unwind: '$tenant' },
      {
        $project: {
          tenantName: '$tenant.name',
          childrenCount: '$count'
        }
      },
      { $sort: { childrenCount: -1 } },
      { $limit: 10 }
    ]);

    // ============= PLATFORM UPTIME =============
    const platformUptime = 98.5;

    // ============= RESPONSE =============
    res.json({
      success: true,
      data: {
        timeRange,
        period: {
          start: startDate,
          end: now
        },
        users: {
          // Total counts only tenant-facing users (superadmin excluded)
          total: totalUsers,
          newInPeriod: newUsersInPeriod,

          // Tenant-level roles
          tenantAdmins: roleCounts.tenantAdmins, // 'admin' + 'director' roles — manage their daycare tenant
          staff: roleCounts.staff,               // 'staff', 'teacher', 'assistant' roles
          parents: roleCounts.parents,           // 'parent' role

          // Platform-level — shown separately, not included in total
          superAdmins: roleCounts.superAdmins
        },
        // Note: children are not users — they are records created by tenant admins/staff
        children: {
          total: totalChildren,
          active: activeChildren,
          byStatus: childrenByStatus,
          newInPeriod: newChildrenInPeriod,
          growthRate: parseFloat(childrenGrowthRate),
          byTenant: childrenByTenant
        },
        tenants: {
          active: activeTenants,
          inactive: inactiveTenants,
          total: activeTenants + inactiveTenants,
          newInPeriod: newTenantsInPeriod,
          cancelledInPeriod: cancelledTenantsInPeriod,
          byStatus: tenantsByStatus,
          byPlan: tenantBreakdown
        },
        metrics: {
          growthRate: parseFloat(growthRate),
          churnRate: parseFloat(churnRate),

          // Churn rate breakdown — surfaced so the UI can display the criteria clearly:
          //   churnRate = (cancelledInPeriod / tenantsAtPeriodStart) × 100
          churnRateCriteria: {
            // Tenants whose status changed to 'cancelled' within the selected time range
            cancelledInPeriod: cancelledTenantsInPeriod,
            // Reconstructed tenant base at the start of the period:
            // current active + cancelled-during-period - new-during-period
            tenantsAtPeriodStart,
            // Plain-English formula for display in tooltips or card subtitles
            formula: 'Tenants cancelled in period ÷ Tenants at period start × 100'
          },

          totalChildrenEnrolled: activeChildren,
          platformUptime: platformUptime
        },
        revenue: {
          periodRevenue: revenueStats[0]?.totalRevenue || 0,
          annualRevenue: annualRevenue[0]?.total || 0,
          periodTransactions: revenueStats[0]?.count || 0
        }
      }
    });

  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching platform analytics',
      error: error.message
    });
  }
};
// Get detailed tenant analytics including children
exports.getTenantAnalytics = async (req, res) => {
  try {
    const { id } = req.params;
    const { timeRange = '30d' } = req.query;

    const now = new Date();
    const startDate = new Date();
    
    switch(timeRange) {
      case '7d': startDate.setDate(now.getDate() - 7); break;
      case '30d': startDate.setDate(now.getDate() - 30); break;
      case '90d': startDate.setDate(now.getDate() - 90); break;
      case '1y': startDate.setFullYear(now.getFullYear() - 1); break;
    }

    const tenant = await Tenant.findById(id);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }

    // Get billing history
    const billingHistory = await TenantBilling.find({
      tenantId: id,
      createdAt: { $gte: startDate }
    }).sort({ createdAt: -1 });

    // Get user counts for this tenant
    const userCounts = await User.aggregate([
      {
        $match: {
          tenantId: mongoose.Types.ObjectId(id),
          status: { $ne: 'deleted' }
        }
      },
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get children counts for this tenant
    const childrenStats = await Child.aggregate([
      {
        $match: {
          tenantId: mongoose.Types.ObjectId(id)
        }
      },
      {
        $group: {
          _id: '$enrollment.status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Total active children
    const activeChildren = await Child.countDocuments({
      tenantId: id,
      'enrollment.status': 'active'
    });

    // Children enrolled in period
    const newChildren = await Child.countDocuments({
      tenantId: id,
      'enrollment.enrollmentDate': { $gte: startDate }
    });

    res.json({
      success: true,
      data: {
        tenant,
        userCounts,
        childrenStats: {
          byStatus: childrenStats,
          active: activeChildren,
          newInPeriod: newChildren
        },
        billingHistory,
        currentBill: tenant.monthlyBill,
        revenueStats: tenant.revenueStats,
        platformPaymentStats: tenant.platformPaymentStats
      }
    });

  } catch (error) {
    console.error('Tenant analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching tenant analytics',
      error: error.message
    });
  }
};

// Get children enrollment trends
exports.getChildrenTrends = async (req, res) => {
  try {
    const { timeRange = '30d', tenantId } = req.query;
    
    const now = new Date();
    const startDate = new Date();
    
    switch(timeRange) {
      case '7d': startDate.setDate(now.getDate() - 7); break;
      case '30d': startDate.setDate(now.getDate() - 30); break;
      case '90d': startDate.setDate(now.getDate() - 90); break;
      case '1y': startDate.setFullYear(now.getFullYear() - 1); break;
    }

    const matchStage = tenantId 
      ? { tenantId: mongoose.Types.ObjectId(tenantId), 'enrollment.enrollmentDate': { $gte: startDate } }
      : { 'enrollment.enrollmentDate': { $gte: startDate } };

    const enrollmentTrends = await Child.aggregate([
      {
        $match: matchStage
      },
      {
        $group: {
          _id: {
            year: { $year: '$enrollment.enrollmentDate' },
            month: { $month: '$enrollment.enrollmentDate' },
            day: { $dayOfMonth: '$enrollment.enrollmentDate' }
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 }
      }
    ]);

    res.json({
      success: true,
      data: enrollmentTrends
    });

  } catch (error) {
    console.error('Children trends error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching children trends',
      error: error.message
    });
  }
};