// controllers/superadmin/daycareApproval.controller.js
const notificationService = require('../../services/notification.service');

exports.getPendingApprovals = async (req, res, next) => {
  try {
    const tenants = await Tenant.find({ approvalStatus: 'pending' })
      .populate('owner')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      data: tenants
    });
  } catch (error) {
    next(error);
  }
};

exports.getApprovalById = async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.id).populate('owner');
    
    res.json({
      success: true,
      data: tenant
    });
  } catch (error) {
    next(error);
  }
};

exports.approveDaycare = async (req, res, next) => {
  try {
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      {
        approvalStatus: 'approved',
        status: 'active',
        approvedAt: new Date(),
        approvedBy: req.user._id
      },
      { new: true }
    ).populate('owner');
    
    // Send notification to tenant owner
    await notificationService.sendNotification({
      recipient: tenant.owner._id,
      type: 'approval',
      title: 'Daycare Approved',
      body: `Your daycare "${tenant.name}" has been approved!`,
      channels: { email: true, inApp: true }
    });
    
    res.json({
      success: true,
      message: 'Daycare approved successfully',
      data: tenant
    });
  } catch (error) {
    next(error);
  }
};

exports.rejectDaycare = async (req, res, next) => {
  try {
    const { reason } = req.body;
    
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      {
        approvalStatus: 'rejected',
        rejectionReason: reason
      },
      { new: true }
    ).populate('owner');
    
    // Send notification
    await notificationService.sendNotification({
      recipient: tenant.owner._id,
      type: 'approval',
      title: 'Daycare Application Rejected',
      body: `Your daycare application has been rejected. Reason: ${reason}`,
      channels: { email: true, inApp: true }
    });
    
    res.json({
      success: true,
      message: 'Daycare rejected',
      data: tenant
    });
  } catch (error) {
    next(error);
  }
};

exports.updateReviewStatus = async (req, res, next) => {
  try {
    const { approvalStatus } = req.body;
    
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.id,
      { approvalStatus },
      { new: true }
    );
    
    res.json({
      success: true,
      message: 'Review status updated',
      data: tenant
    });
  } catch (error) {
    next(error);
  }
};
