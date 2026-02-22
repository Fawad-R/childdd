// controllers/superadmin/user.controller.js

const User = require('../../models/User');
const Tenant = require('../../models/Tenant');

const bcrypt = require('bcryptjs');
const sendEmailService = require("../../services/send.email.service");
const crypto = require("crypto");

function generateTempPassword(length = 12) {
  return crypto.randomBytes(length).toString("base64").slice(0, length);
}

/**
 * Create a new admin user (superadmin only)
 */
exports.createUser = async (req, res, next) => {
  try {
    console.log('>>>>>>>>>>>>> req', req.body);
    const { email, profile, password, tenantId } = req.body;

    // Validate required fields
    if (!email || !profile?.firstName || !profile?.lastName) {
      return res.status(400).json({ 
        message: 'Email, first name, and last name are required' 
      });
    }

    // Ensure only superadmin can access this endpoint
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        message: 'Access denied. Only superadmin can manage admin users' 
      });
    }

    // Validate tenantId is provided
    if (!tenantId) {
      return res.status(400).json({ 
        message: 'Tenant ID is required for admin creation' 
      });
    }

    // Check if email already exists
    const existing = await User.findOne({ email });
    console.log('>>>>>>>>>>>>> existing', existing);

    if (existing) {
      return res.status(409).json({ message: 'Email already exists' });
    }

    // Generate temporary password if not provided
    const tempPassword = password || generateTempPassword(8);
    const hashedPassword = await bcrypt.hash(tempPassword, 10);

    // Create admin user with pending approval status
    const user = await User.create({
      email,
      role: 'admin', // Force role to be admin
      profile,
      password: hashedPassword,
      tenantId,
      createdBy: req.user._id,
      approvalStatus: 'pending',
      status: 'inactive' // Inactive until approved
    });
 await Tenant.updateOne(
      { _id: tenantId },
      { $inc: { "currentCounts.admins": 1 } },
      // { session },
    );
    // Send temporary password email
    await sendEmailService.sendTempPasswordEmail({
      name: `${user.profile.firstName} ${user.profile.lastName}`,
      email: user.email,
      tempPassword,
      role: "admin",
    });

    res.status(201).json({ 
      success: true, 
      data: user,
      message: 'Admin user created successfully. Temporary password sent to email.' 
    });
  } catch (error) {
    console.log('>>>>>>>>>>>>> error creating admin user', error);
    next(error);
  }
};

/**
 * Get all admin users (superadmin only)
 */
exports.getUsers = async (req, res, next) => {
  try {
    // Ensure only superadmin can access this endpoint
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        message: 'Access denied. Only superadmin can view admin users' 
      });
    }

    const { status, approvalStatus, search, tenantId } = req.query;

    const query = {
      role: 'admin' // Only fetch admin users
    };

    // Filter by approval status
    if (approvalStatus) {
      query.approvalStatus = approvalStatus;
    }

    // Filter by active/inactive status
    if (status) {
      query.status = status;
    }

    // Filter by tenant
    if (tenantId) {
      query.tenantId = tenantId;
    }

    // Search functionality
    if (search) {
      query.$or = [
        { email: { $regex: search, $options: 'i' } },
        { 'profile.firstName': { $regex: search, $options: 'i' } },
        { 'profile.lastName': { $regex: search, $options: 'i' } }
      ];
    }

    const users = await User.find(query)
      .select('-password')
      .populate('tenantId', 'name email')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: users });
  } catch (error) {
    console.log('>>>>>>>>>>>>> error fetching admin users', error);
    next(error);
  }
};

/**
 * Get single admin user by ID (superadmin only)
 */
exports.getUserById = async (req, res, next) => {
  try {
    // Ensure only superadmin can access this endpoint
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        message: 'Access denied. Only superadmin can view admin users' 
      });
    }

    const user = await User.findOne({ 
      _id: req.params.id,
      role: 'admin' // Ensure we only fetch admin users
    })
    .select('-password')
    .populate('tenantId', 'name email');

    if (!user) {
      return res.status(404).json({ message: 'Admin user not found' });
    }

    res.json({ success: true, data: user });
  } catch (error) {
    console.log('>>>>>>>>>>>>> error fetching admin user', error);
    next(error);
  }
};

/**
 * Update admin user (superadmin only)
 */
exports.updateUser = async (req, res, next) => {
  try {
    // Ensure only superadmin can access this endpoint
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        message: 'Access denied. Only superadmin can update admin users' 
      });
    }

    const { profile, tenantId } = req.body;

    const updateData = {};
    if (profile) updateData.profile = profile;
    if (tenantId) updateData.tenantId = tenantId;

    const updated = await User.findOneAndUpdate(
      { 
        _id: req.params.id,
        role: 'admin' // Ensure we only update admin users
      },
      updateData,
      { new: true }
    )
    .select('-password')
    .populate('tenantId', 'name email');

    if (!updated) {
      return res.status(404).json({ message: 'Admin user not found' });
    }

    res.json({ success: true, data: updated });
  } catch (error) {
    console.log('>>>>>>>>>>>>> error updating admin user', error);
    next(error);
  }
};

/**
 * Change admin user status (active/inactive)
 */
exports.changeStatus = async (req, res, next) => {
  try {
    // Ensure only superadmin can access this endpoint
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        message: 'Access denied. Only superadmin can change admin user status' 
      });
    }

    const { status } = req.body;

    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ 
        message: 'Invalid status. Must be "active" or "inactive"' 
      });
    }

    const user = await User.findOneAndUpdate(
      { 
        _id: req.params.id,
        role: 'admin' // Ensure we only update admin users
      },
      { status },
      { new: true }
    )
    .select('-password')
    .populate('tenantId', 'name email');

    if (!user) {
      return res.status(404).json({ message: 'Admin user not found' });
    }

    res.json({ success: true, data: user });
  } catch (error) {
    console.log('>>>>>>>>>>>>> error changing admin user status', error);
    next(error);
  }
};

/**
 * Approve or reject admin user
 */
exports.approveAdmin = async (req, res, next) => {
  try {
    // Ensure only superadmin can access this endpoint
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        message: 'Access denied. Only superadmin can approve admin users' 
      });
    }

    const { approvalStatus } = req.body;

    if (!['approved', 'rejected'].includes(approvalStatus)) {
      return res.status(400).json({ 
        message: 'Invalid approval status. Must be "approved" or "rejected"' 
      });
    }

    const updateData = {
      approvalStatus,
      // If approved, set status to active
      ...(approvalStatus === 'approved' && { status: 'active' })
    };

    const user = await User.findOneAndUpdate(
      { 
        _id: req.params.id,
        role: 'admin' // Ensure we only approve admin users
      },
      updateData,
      { new: true }
    )
    .select('-password')
    .populate('tenantId', 'name email');

    if (!user) {
      return res.status(404).json({ message: 'Admin user not found' });
    }

    // Send approval/rejection email
    // if (approvalStatus === 'approved') {
    //   await sendEmailService.sendApprovalEmail({
    //     name: `${user.profile.firstName} ${user.profile.lastName}`,
    //     email: user.email,
    //     role: "admin",
    //   });
    // } else {
    //   await sendEmailService.sendRejectionEmail({
    //     name: `${user.profile.firstName} ${user.profile.lastName}`,
    //     email: user.email,
    //     role: "admin",
    //   });
    // }

    res.json({ 
      success: true, 
      data: user,
      message: `Admin user ${approvalStatus} successfully` 
    });
  } catch (error) {
    console.log('>>>>>>>>>>>>> error approving/rejecting admin user', error);
    next(error);
  }
};

/**
 * Delete admin user (superadmin only)
 */
exports.deleteUser = async (req, res, next) => {
  try {
    // Ensure only superadmin can access this endpoint
    if (req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        message: 'Access denied. Only superadmin can delete admin users' 
      });
    }

    const deleted = await User.findOneAndDelete({ 
      _id: req.params.id,
      role: 'admin' // Ensure we only delete admin users
    });

    if (!deleted) {
      return res.status(404).json({ message: 'Admin user not found' });
    }
    console.log('req.tenantId for superrr',req.tenantId)
 await Tenant.updateOne(
      { _id: req.body.tenantId },
      { $inc: { "currentCounts.admins": -1 } },
      // { session },
    );
    res.json({ 
      success: true, 
      message: 'Admin user deleted successfully' 
    });
  } catch (error) {
    console.log('>>>>>>>>>>>>> error deleting admin user', error);
    next(error);
  }
};