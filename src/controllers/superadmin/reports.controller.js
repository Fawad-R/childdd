// controllers/admin/reports.controller.js
const Tenant = require('../../models/Tenant');
const Child = require('../../models/Child');
const Attendance = require('../../models/Attendance');
const TimeTracking = require('../../models/TimeTracking');
const StaffProfile = require('../../models/Staff');
const ParentInvoice = require('../../models/Billing');
const TenantBilling = require('../../models/TenantBilling');

// Get report summary stats
exports.getReportStats = async (req, res) => {
  try {
    const { dateFrom, dateTo } = req.query;
    
    const startDate = dateFrom ? new Date(dateFrom) : new Date(new Date().setMonth(new Date().getMonth() - 1));
    const endDate = dateTo ? new Date(dateTo) : new Date();

    console.log('Fetching stats for period:', startDate, 'to', endDate);

    // ============= ATTENDANCE RATE =============
    const totalAttendanceRecords = await Attendance.countDocuments({
      date: { $gte: startDate, $lte: endDate }
    });
    
    const presentRecords = await Attendance.countDocuments({
      date: { $gte: startDate, $lte: endDate },
      status: 'present'
    });
    
    console.log('Attendance records:', { total: totalAttendanceRecords, present: presentRecords });
    
    const attendanceRate = totalAttendanceRecords > 0 
      ? ((presentRecords / totalAttendanceRecords) * 100).toFixed(1)
      : 0;

    // ============= STAFF-CHILD RATIO =============
    const totalStaff = await StaffProfile.countDocuments({
      status: 'active'
    });
    
    const totalChildren = await Child.countDocuments({
      'enrollment.status': 'active'
    });
    
    console.log('Staff and Children counts:', { staff: totalStaff, children: totalChildren });
    
    const staffChildRatio = totalStaff > 0 
      ? `1:${(totalChildren / totalStaff).toFixed(1)}`
      : '0:0';

    // ============= PAYROLL =============
    const payrollData = await TimeTracking.aggregate([
      {
        $match: {
          date: { $gte: startDate, $lte: endDate },
          totalHours: { $exists: true }
        }
      },
      {
        $group: {
          _id: null,
          totalHours: { $sum: '$totalHours' }
        }
      }
    ]);
    
    console.log('Payroll data:', payrollData);
    
    const averageHourlyRate = 15;
    const totalPayroll = payrollData[0]?.totalHours 
      ? (payrollData[0].totalHours * averageHourlyRate)
      : 0;

    // ============= COMPLIANCE RATE =============
    const activeChildren = await Child.countDocuments({
      'enrollment.status': 'active'
    });
    
    const childrenWithDocs = await Child.countDocuments({
      'enrollment.status': 'active',
      'documents.0': { $exists: true }
    });
    
    console.log('Compliance:', { activeChildren, childrenWithDocs });
    
    const complianceRate = activeChildren > 0
      ? ((childrenWithDocs / activeChildren) * 100).toFixed(1)
      : 0;

    const result = {
      success: true,
      data: {
        attendanceRate: parseFloat(attendanceRate),
        staffChildRatio,
        totalPayroll: Math.round(totalPayroll),
        complianceRate: parseFloat(complianceRate),
        period: {
          from: startDate,
          to: endDate
        }
      }
    };

    console.log('Sending response:', result);

    res.json(result);

  } catch (error) {
    console.error('Report stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching report stats',
      error: error.message
    });
  }
};

// Generate Attendance Report Data
exports.generateAttendanceReport = async (req, res) => {
  try {
    const { dateFrom, dateTo } = req.query;
    
    console.log('Generating attendance report:', { dateFrom, dateTo });
    
    const startDate = new Date(dateFrom);
    const endDate = new Date(dateTo);

    // First check if we have any attendance records
    const totalRecords = await Attendance.countDocuments();
    console.log('Total attendance records in DB:', totalRecords);

    const attendanceData = await Attendance.aggregate([
      {
        $match: {
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $lookup: {
          from: 'children',
          localField: 'childId',
          foreignField: '_id',
          as: 'child'
        }
      },
      {
        $unwind: {
          path: '$child',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $lookup: {
          from: 'tenants',
          localField: 'tenantId',
          foreignField: '_id',
          as: 'tenant'
        }
      },
      {
        $unwind: {
          path: '$tenant',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $group: {
          _id: {
            tenantId: '$tenantId',
            tenantName: '$tenant.name',
            status: '$status'
          },
          count: { $sum: 1 }
        }
      },
      {
        $group: {
          _id: {
            tenantId: '$_id.tenantId',
            tenantName: '$_id.tenantName'
          },
          statusBreakdown: {
            $push: {
              status: '$_id.status',
              count: '$count'
            }
          },
          totalRecords: { $sum: '$count' }
        }
      },
      {
        $sort: { '_id.tenantName': 1 }
      }
    ]);

    console.log('Attendance data found:', attendanceData.length, 'tenants');

    res.json({
      success: true,
      data: {
        attendanceData,
        period: {
          from: startDate,
          to: endDate
        }
      }
    });

  } catch (error) {
    console.error('Attendance report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating attendance report',
      error: error.message
    });
  }
};

// Generate Payroll Report Data
exports.generatePayrollReport = async (req, res) => {
  try {
    const { dateFrom, dateTo } = req.query;
    
    console.log('Generating payroll report:', { dateFrom, dateTo });
    
    const startDate = new Date(dateFrom);
    const endDate = new Date(dateTo);

    // Check total time tracking records
    const totalTimeRecords = await TimeTracking.countDocuments();
    console.log('Total time tracking records in DB:', totalTimeRecords);

    const payrollData = await TimeTracking.aggregate([
      {
        $match: {
          date: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'user'
        }
      },
      {
        $unwind: {
          path: '$user',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $lookup: {
          from: 'tenants',
          localField: 'tenantId',
          foreignField: '_id',
          as: 'tenant'
        }
      },
      {
        $unwind: {
          path: '$tenant',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $group: {
          _id: {
            tenantId: '$tenantId',
            tenantName: '$tenant.name',
            userId: '$userId',
            userName: { 
              $concat: [
                { $ifNull: ['$user.firstName', 'Unknown'] }, 
                ' ', 
                { $ifNull: ['$user.lastName', 'User'] }
              ] 
            }
          },
          totalHours: { $sum: { $ifNull: ['$totalHours', 0] } },
          overtimeHours: { $sum: { $ifNull: ['$overtime', 0] } },
          daysWorked: { $sum: 1 }
        }
      },
      {
        $addFields: {
          regularPay: { $multiply: ['$totalHours', 15] },
          overtimePay: { $multiply: ['$overtimeHours', 22.5] }
        }
      },
      {
        $addFields: {
          totalPay: { $add: ['$regularPay', '$overtimePay'] }
        }
      },
      {
        $sort: { '_id.tenantName': 1, '_id.userName': 1 }
      }
    ]);

    console.log('Payroll data found:', payrollData.length, 'employees');

    const grandTotal = payrollData.reduce((sum, item) => sum + item.totalPay, 0);

    res.json({
      success: true,
      data: {
        payrollData,
        grandTotal,
        period: {
          from: startDate,
          to: endDate
        }
      }
    });

  } catch (error) {
    console.error('Payroll report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating payroll report',
      error: error.message
    });
  }
};

// Generate Staff Ratio Report Data
exports.generateStaffRatioReport = async (req, res) => {
  try {
    console.log('Generating staff ratio report');

    // Check counts first
    const totalTenants = await Tenant.countDocuments({ status: 'active' });
    const totalStaffProfiles = await StaffProfile.countDocuments({ status: 'active' });
    const totalActiveChildren = await Child.countDocuments({ 'enrollment.status': 'active' });
    
    console.log('Totals:', { tenants: totalTenants, staff: totalStaffProfiles, children: totalActiveChildren });

    const ratioData = await Tenant.aggregate([
      {
        $match: { status: 'active' }
      },
      {
        $lookup: {
          from: 'staffprofiles',
          let: { tenantId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$tenantId', '$$tenantId'] },
                    { $eq: ['$status', 'active'] }
                  ]
                }
              }
            }
          ],
          as: 'staffList'
        }
      },
      {
        $lookup: {
          from: 'children',
          let: { tenantId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$tenantId', '$$tenantId'] },
                    { $eq: ['$enrollment.status', 'active'] }
                  ]
                }
              }
            }
          ],
          as: 'childrenList'
        }
      },
      {
        $project: {
          name: 1,
          staffCount: { $size: '$staffList' },
          childrenCount: { $size: '$childrenList' }
        }
      },
      {
        $addFields: {
          ratio: {
            $cond: {
              if: { $gt: ['$staffCount', 0] },
              then: { $divide: ['$childrenCount', '$staffCount'] },
              else: 0
            }
          }
        }
      },
      {
        $sort: { ratio: -1 }
      }
    ]);

    console.log('Staff ratio data found:', ratioData.length, 'tenants');
    console.log('Sample data:', ratioData.slice(0, 2));

    res.json({
      success: true,
      data: {
        ratioData
      }
    });

  } catch (error) {
    console.error('Staff ratio report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating staff ratio report',
      error: error.message
    });
  }
};

// Generate Compliance Report Data
exports.generateComplianceReport = async (req, res) => {
  try {
    console.log('Generating compliance report');

    // Check counts
    const totalActiveTenants = await Tenant.countDocuments({ status: 'active' });
    const totalActiveChildren = await Child.countDocuments({ 'enrollment.status': 'active' });
    
    console.log('Totals:', { tenants: totalActiveTenants, children: totalActiveChildren });

    const complianceData = await Tenant.aggregate([
      {
        $match: { status: 'active' }
      },
      {
        $lookup: {
          from: 'children',
          let: { tenantId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$tenantId', '$$tenantId'] },
                    { $eq: ['$enrollment.status', 'active'] }
                  ]
                }
              }
            },
            {
              $project: {
                hasDocuments: { $gt: [{ $size: { $ifNull: ['$documents', []] } }, 0] },
                hasImmunization: { $gt: [{ $size: { $ifNull: ['$immunization', []] } }, 0] }
              }
            }
          ],
          as: 'children'
        }
      },
      {
        $project: {
          name: 1,
          totalChildren: { $size: '$children' },
          childrenWithDocs: {
            $size: {
              $filter: {
                input: '$children',
                as: 'child',
                cond: '$$child.hasDocuments'
              }
            }
          },
          childrenWithImmunization: {
            $size: {
              $filter: {
                input: '$children',
                as: 'child',
                cond: '$$child.hasImmunization'
              }
            }
          }
        }
      },
      {
        $addFields: {
          docComplianceRate: {
            $cond: {
              if: { $gt: ['$totalChildren', 0] },
              then: { $multiply: [{ $divide: ['$childrenWithDocs', '$totalChildren'] }, 100] },
              else: 0
            }
          },
          immunizationComplianceRate: {
            $cond: {
              if: { $gt: ['$totalChildren', 0] },
              then: { $multiply: [{ $divide: ['$childrenWithImmunization', '$totalChildren'] }, 100] },
              else: 0
            }
          }
        }
      },
      {
        $sort: { name: 1 }
      }
    ]);

    console.log('Compliance data found:', complianceData.length, 'tenants');
    console.log('Sample data:', complianceData.slice(0, 2));

    res.json({
      success: true,
      data: {
        complianceData
      }
    });

  } catch (error) {
    console.error('Compliance report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating compliance report',
      error: error.message
    });
  }
};

// Generate Revenue Report Data
exports.generateRevenueReport = async (req, res) => {
  try {
    const { dateFrom, dateTo } = req.query;
    
    console.log('Generating revenue report:', { dateFrom, dateTo });
    
    const startDate = new Date(dateFrom);
    const endDate = new Date(dateTo);

    // Check totals
    const totalParentInvoices = await ParentInvoice.countDocuments({ status: 'paid' });
    const totalTenantBilling = await TenantBilling.countDocuments({ status: 'paid' });
    
    console.log('Total invoices:', { parent: totalParentInvoices, platform: totalTenantBilling });

    // Parent revenue
    const parentRevenue = await ParentInvoice.aggregate([
      {
        $match: {
          status: 'paid',
          paidAt: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $lookup: {
          from: 'tenants',
          localField: 'tenantId',
          foreignField: '_id',
          as: 'tenant'
        }
      },
      {
        $unwind: {
          path: '$tenant',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $group: {
          _id: {
            tenantId: '$tenantId',
            tenantName: '$tenant.name'
          },
          totalRevenue: { $sum: '$total' },
          invoiceCount: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.tenantName': 1 }
      }
    ]);

    // Platform revenue
    const platformRevenue = await TenantBilling.aggregate([
      {
        $match: {
          status: 'paid',
          paidAt: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $lookup: {
          from: 'tenants',
          localField: 'tenantId',
          foreignField: '_id',
          as: 'tenant'
        }
      },
      {
        $unwind: {
          path: '$tenant',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $group: {
          _id: {
            tenantId: '$tenantId',
            tenantName: '$tenant.name'
          },
          totalRevenue: { $sum: '$total' },
          invoiceCount: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.tenantName': 1 }
      }
    ]);

    console.log('Revenue data found:', { parent: parentRevenue.length, platform: platformRevenue.length });

    const summary = {
      totalParentRevenue: parentRevenue.reduce((sum, t) => sum + t.totalRevenue, 0),
      totalPlatformRevenue: platformRevenue.reduce((sum, t) => sum + t.totalRevenue, 0)
    };

    res.json({
      success: true,
      data: {
        parentRevenue,
        platformRevenue,
        summary,
        period: {
          from: startDate,
          to: endDate
        }
      }
    });

  } catch (error) {
    console.error('Revenue report error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating revenue report',
      error: error.message
    });
  }
};