// controllers/admin/staff.controller.js
const mongoose = require('mongoose');
const crypto = require('crypto');
const ApiError = require('../../utils/ApiError');
const bcrypt = require('bcryptjs');

const StaffProfile = require('../../models/Staff');
const User = require('../../models/User');
const Classroom = require('../../models/Classroom');

// ---------------------------
// Helpers
// ---------------------------
function generateTempPassword(length = 12) {
  return crypto.randomBytes(length).toString('base64').slice(0, length);
}

// ---------------------------
// Get All Staff
// ---------------------------
exports.getAllStaff = async (req, res, next) => {
  try {
    if (!req.tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant context is missing' });
    }

    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
    const { status } = req.query;

    const query = { tenantId: req.tenantId };

    if (status) query.status = status;

    // Fetch staff profiles + populate user & classroom
    const [staff, total] = await Promise.all([
      StaffProfile.find(query)
        .populate('userId', 'email profile')
        .populate('classroom', 'title')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      StaffProfile.countDocuments(query)
    ]);

    res.json({
      success: true,
      data: {
        staff,
        totalPages: Math.ceil(total / limit),
        currentPage: page,
        total
      }
    });

  } catch (err) {
    next(err);
  }
};

// ---------------------------
// Get Staff By ID
// ---------------------------
exports.getStaffById = async (req, res, next) => {
  try {
    const staff = await StaffProfile.findById(req.params.id)
      .populate('userId', 'email profile')
      .populate('classroom', 'title');

    if (!staff) throw new ApiError(404, 'Staff not found');

    res.json({ success: true, data: staff });
  } catch (err) {
    next(err);
  }
};

// ---------------------------
// Create Staff
// ---------------------------
exports.createStaff = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    console.log('>>>>>>>>>>>>>> req.body',req.body)
    const { name, email, role, classroom } = req.body;

    if (!name || !email || !role) {
      throw new ApiError(400, 'Name, email and role are required');
    }

    const [firstName, ...rest] = name.split(' ');
    const lastName = rest.join(' ') || '';

    const p = generateTempPassword(8);
    console.log('p >>>>>>>>>>>',p)
let password = await bcrypt.hash(p, 12);
    // Create user
    const user = await User.create([{
      email,
      role: 'staff',
      profile: { firstName, lastName },
      password, // hashed in pre-save hook
      tenantId: req.tenantId,
      createdBy: req.user._id
    }], { session });

    const staffProfile = await StaffProfile.create([{
      userId: user[0]._id,
      tenantId: req.tenantId,
      role,
      classroom: classroom || null
    }], { session });

    // Assign classroom
    if (classroom) {
      await Classroom.updateMany(
        { teacher: user[0]._id },
        { $unset: { teacher: "" } },
        { session }
      );

      await Classroom.findByIdAndUpdate(classroom, { teacher: user[0]._id }, { session });
    }

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({
      success: true,
      message: 'Staff created successfully',
      data: staffProfile[0],
      password
    });

  } catch (err) {
    try { await session.abortTransaction(); } catch (e) {}
    session.endSession();
    next(err);
  }
};

// ---------------------------
// Update Staff
// ---------------------------
exports.updateStaff = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { role, classroom, firstName, lastName } = req.body;

    const staff = await StaffProfile.findById(req.params.id).session(session);
    if (!staff) throw new ApiError(404, 'Staff not found');

    // Update StaffProfile
    if (role) staff.role = role;

    // Update classroom
    if (classroom !== undefined) {
      if (staff.classroom) {
        await Classroom.findByIdAndUpdate(staff.classroom, { teacher: null }, { session });
      }

      if (classroom) {
        await Classroom.findByIdAndUpdate(classroom, { teacher: staff.userId }, { session });
        staff.classroom = classroom;
      } else {
        staff.classroom = null;
      }
    }

    // Update User profile
    const user = await User.findById(staff.userId).session(session);
    if (firstName) user.profile.firstName = firstName;
    if (lastName) user.profile.lastName = lastName;
    await user.save({ session });

    await staff.save({ session });
    await session.commitTransaction();
    session.endSession();

    res.json({ success: true, message: 'Staff updated successfully' });
  } catch (err) {
    try { await session.abortTransaction(); } catch (e) {}
    session.endSession();
    next(err);
  }
};

// ---------------------------
// Delete Staff
// ---------------------------
exports.deleteStaff = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const staff = await StaffProfile.findById(req.params.id).session(session);
    if (!staff) throw new ApiError(404, 'Staff not found');

    if (staff.classroom) {
      await Classroom.findByIdAndUpdate(staff.classroom, { teacher: null }, { session });
    }

    await StaffProfile.deleteOne({ _id: staff._id }, { session });
    await User.deleteOne({ _id: staff.userId }, { session });

    await session.commitTransaction();
    session.endSession();

    res.json({ success: true, message: 'Staff deleted successfully' });

  } catch (err) {
    try { await session.abortTransaction(); } catch (e) {}
    session.endSession();
    next(err);
  }
};
