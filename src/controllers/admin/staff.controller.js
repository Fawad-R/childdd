
// ============================================================================
// ADMIN CONTROLLERS
// ============================================================================

// controllers/admin/staff.controller.js
const  StaffProfile  = require('../../models/Staff');
const User = require('../../models/User');
const Tenant = require('../../models/Tenant');
const mongoose = require('mongoose');
const ApiError = require('../../utils/ApiError');

exports.getAllStaff = async (req, res, next) => {
  try {
    // --------------------------------------------------
    // 1. Validate tenant context
    // --------------------------------------------------
    if (!req.tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant context is missing'
      });
    }

    // --------------------------------------------------
    // 2. Sanitize & validate query params
    // --------------------------------------------------
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
    const { status } = req.query;

    const query = {
      tenantId: req.tenantId,
      role: 'staff'
    };

    if (status) {
      query.status = status;
    }

    // --------------------------------------------------
    // 3. Execute queries in parallel
    // --------------------------------------------------
    const [staff, total] = await Promise.all([
      User.find(query)
        .populate('tenantId')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      User.countDocuments(query)
    ]);

    // --------------------------------------------------
    // 4. Handle empty state explicitly
    // --------------------------------------------------
    if (!staff.length) {
      return res.json({
        success: true,
        message: 'No staff members found',
        data: {
          staff: [],
          totalPages: 0,
          currentPage: page,
          total: 0
        }
      });
    }

    // --------------------------------------------------
    // 5. Success response
    // --------------------------------------------------
    res.json({
      success: true,
      data: {
        staff,
        totalPages: Math.ceil(total / limit),
        currentPage: page,
        total
      }
    });

  } catch (error) {
    next(error);
  }
};


exports.getStaffById = async (req, res, next) => {
  try {
    const staff = await User.findOne({
      _id: req.params.id,
      tenantId: req.tenantId
    }).populate('tenantId');

    if (!staff) {
      throw new ApiError(404, 'Staff member not found');
    }

    const profile = await StaffProfile.findOne({ userId: staff._id });

    res.json({
      success: true,
      data: {
        ...staff.toObject(),
        staffProfile: profile
      }
    });

  } catch (error) {
    next(error);
  }
};




exports.createStaff = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { email, password, profile, staffProfile } = req.body;

    if (!email || !password || !staffProfile) {
      throw new ApiError(400, 'Missing required fields');
    }

    // Create user
    const user = await User.create([{
      email,
      password,
      role: 'staff',
      tenantId: req.tenantId,
      profile,
      createdBy: req.user._id
    }], { session });

    // Create staff profile
    await StaffProfile.create([{
      userId: user[0]._id,
      tenantId: req.tenantId,
      ...staffProfile
    }], { session });

    // Update tenant
    await Tenant.findByIdAndUpdate(
      req.tenantId,
      { $inc: { 'currentCounts.staff': 1 } },
      { session }
    );

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      success: true,
      message: 'Staff member created successfully',
      data: user[0]
    });

  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    next(error);
  }
};


exports.updateStaff = async (req, res, next) => {
  try {
    const updates = {};

    if (req.body.profile) {
      for (const key in req.body.profile) {
        updates[`profile.${key}`] = req.body.profile[key];
      }
    }

    if (req.body.status !== undefined) updates.status = req.body.status;
    if (req.body.isActive !== undefined) updates.isActive = req.body.isActive;

    if (Object.keys(updates).length === 0) {
      throw new ApiError(400, 'No valid fields provided for update');
    }

    const user = await User.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { $set: updates },
      {
        new: true,
        runValidators: true,
        context: 'query' // IMPORTANT
      }
    );

    if (!user) {
      throw new ApiError(404, 'Staff member not found');
    }

    res.json({
      success: true,
      message: 'Staff updated successfully',
      data: user
    });

  } catch (error) {
    next(error);
  }
};


exports.deleteStaff = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const user = await User.findOneAndDelete(
      { _id: req.params.id, tenantId: req.tenantId },
      { session }
    );

    if (!user) {
      throw new ApiError(404, 'Staff member not found');
    }

    await StaffProfile.findOneAndDelete(
      { userId: user._id },
      { session }
    );

    await Tenant.findByIdAndUpdate(
      req.tenantId,
      { $inc: { 'currentCounts.staff': -1 } },
      { session }
    );

    await session.commitTransaction();
    session.endSession();

    res.json({
      success: true,
      message: 'Staff deleted successfully'
    });

  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    next(error);
  }
};

