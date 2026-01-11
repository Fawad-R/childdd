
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
    const { name, email, role, classroom } = req.body;

    if (!name || !email || !role) {
      throw new ApiError(400, 'Name, email and role are required');
    }

    // Split full name
    const [firstName, ...rest] = name.split(" ");
    const lastName = rest.join(" ");

    // Create user (without password for now - can auto generate or invite)
    const user = await User.create([{
      email,
      role: 'staff',
      profile: {
        firstName,
        lastName
      },
      tenantId: req.tenantId,
      createdBy: req.user._id
    }], { session });

    const userId = user[0]._id;

    // Create StaffProfile
    await StaffProfile.create([{
      userId,
      tenantId: req.tenantId,
      role,
      classroom: classroom || null
    }], { session });

    // Assign classroom if provided
    if (classroom) {
      // optional: remove previous teacher
      await Classroom.updateMany(
        { teacher: userId },
        { $unset: { teacher: "" } },
        { session }
      );

      await Classroom.findByIdAndUpdate(
        classroom,
        { teacher: userId },
        { session }
      );
    }

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      success: true,
      message: "Staff created successfully",
      data: user[0]
    });

  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    next(error);
  }
};




exports.updateStaff = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { role, classroom } = req.body;

    const staff = await StaffProfile.findOne({
      userId: req.params.id,
      tenantId: req.tenantId
    }).session(session);

    if (!staff) throw new ApiError(404, 'Staff not found');

    // Role change
    if (role) staff.role = role;

    // Classroom reassignment
    if (classroom !== undefined) {
      // Unassign old classroom
      if (staff.classroom) {
        await Classroom.findByIdAndUpdate(
          staff.classroom,
          { teacher: null },
          { session }
        );
      }

      // Assign new classroom
      if (classroom) {
        await Classroom.findByIdAndUpdate(
          classroom,
          { teacher: staff.userId },
          { session }
        );
      }

      staff.classroom = classroom || null;
    }

    await staff.save({ session });
    await session.commitTransaction();
    session.endSession();

    res.json({ success: true, message: 'Staff updated successfully' });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    next(err);
  }
};



exports.deleteStaff = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const staff = await StaffProfile.findOne({ userId: req.params.id }).session(session);
    if (!staff) throw new ApiError(404, 'Staff not found');

    if (staff.classroom) {
      await Classroom.findByIdAndUpdate(staff.classroom, { teacher: null }, { session });
    }

    await StaffProfile.deleteOne({ userId: req.params.id }, { session });
    await User.deleteOne({ _id: req.params.id }, { session });

    await session.commitTransaction();
    session.endSession();
    res.json({ success: true, message: 'Staff deleted' });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    next(err);
  }
};


