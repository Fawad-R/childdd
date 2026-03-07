require("dotenv").config();

// controllers/admin/staff.controller.js
const mongoose = require("mongoose");
const crypto = require("crypto");
const ApiError = require("../../utils/ApiError");
const StaffAttendance = require("../../models/StaffAttendance");

const bcrypt = require("bcryptjs");

const StaffProfile = require("../../models/Staff");
const User = require("../../models/User");
const Tenant = require("../../models/Tenant");
const Classroom = require("../../models/Classroom");
const sendEmailService = require("../../services/send.email.service");

// ---------------------------
// Helpers
// ---------------------------
function generateTempPassword(length = 12) {
  return crypto.randomBytes(length).toString("base64").slice(0, length);
}

// ---------------------------
// Get All Staff
// ---------------------------
exports.getAllStaff = async (req, res, next) => {
  try {
    if (!req.tenantId) {
      return res
        .status(400)
        .json({ success: false, message: "Tenant context is missing" });
    }

    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      100,
    );
    const { status } = req.query;

    const query = { tenantId: req.tenantId };

    if (status) query.status = status;

    // Fetch staff profiles + populate user & classroom
    const [staff, total] = await Promise.all([
      StaffProfile.find(query)
        .populate("userId", "email profile")
        .populate("classroom", "title")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      StaffProfile.countDocuments(query),
    ]);

    res.json({
      success: true,
      data: {
        staff,
        totalPages: Math.ceil(total / limit),
        currentPage: page,
        total,
      },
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
    const staff = await StaffProfile.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
    })
      .populate("userId", "email profile")
      .populate("classroom", "title");
    // password
    if (!staff) {
      throw new ApiError(404, "Staff not found");
    }

    // Normalize today
    // Normalize today range
    // const startOfDay = new Date();
    // startOfDay.setHours(0, 0, 0, 0);

    // const endOfDay = new Date();
    // endOfDay.setHours(23, 59, 59, 999);

    // const attendance = await StaffAttendance.findOne({
    //   tenantId: req.tenantId,
    //   staffId: staff.userId._id,
    //   date: {
    //     $gte: startOfDay,
    //     $lte: endOfDay,
    //   },
    // }).select("status clockIn clockOut totalHours notes");

    // console.log("today >>>>>>>>>", attendance);

    res.json({
      success: true,
      data: {
        staff,
        // attendance: attendance || null,
      },
    });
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
    console.log("this is calc", req.body);

  try {
    console.log(">>>>>>>>>>>>>> req.body", req.body);
    const { name, email, role, classroom } = req.body;

    if (!name || !email || !role) {
      throw new ApiError(400, "Name, email and role are required");
    }

    // const [firstName, ...rest] = name.split(" ");
    // const lastName = rest.join(" ") || "";

    const p = generateTempPassword(8);
    console.log("p >>>>>>>>>>>", p);
    let password = await bcrypt.hash(p, 12);

    const trimmedName = name.trim();
    const parts = trimmedName.split(" ");

    const firstName = parts[0];
    const lastName = parts.length > 1 ? parts.slice(1).join(" ") : "";

    // Create user
    const user = await User.create(
      [
        {
          email,
          role: "staff",
          profile: { firstName, lastName },
          password, // hashed in pre-save hook
          tenantId: req.tenantId,
          createdBy: req.user._id,
        },
      ],
      { session },
    );

    const staffProfile = await StaffProfile.create(
      [
        {
          userId: user[0]._id,
          tenantId: req.tenantId,
          role,
          classroom: classroom || null,
        },
      ],
      { session },
    );

    // Assign classroom
    if (classroom) {
      await Classroom.updateMany(
        { teacher: user[0]._id },
        { $unset: { teacher: "" } },
        { session },
      );

      await Classroom.findByIdAndUpdate(
        classroom,
        { teacher: user[0]._id },
        { session },
      );
    }
    await Tenant.updateOne(
      { _id: req.tenantId },
      { $inc: { "currentCounts.staff": 1 } },
      { session },
    );
    await session.commitTransaction();
    session.endSession();

    const createdUser = user[0];


    await sendEmailService.sendTempPasswordEmail({
      // name,
      // name: `${user.profile.firstName} ${user.profile.lastName}`,
      name: `${createdUser.profile.firstName} ${createdUser.profile.lastName}`.trim(),

      email,
      tempPassword: p,
      role: "staff",
    });

    res.status(201).json({
      success: true,
      message: "Staff created successfully",
      data: staffProfile[0],
      password,
    });
  } catch (err) {
  try {
    await session.abortTransaction();
  } catch (e) {}

  session.endSession();

  // Handle duplicate email error
  if (err.code === 11000 && err.keyPattern?.email) {
    return next(new ApiError(400, "Email already exists"));
  }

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
    if (!staff) throw new ApiError(404, "Staff not found");

    // Update StaffProfile
    if (role) staff.role = role;

    // Update classroom
    if (classroom !== undefined) {
      if (staff.classroom) {
        await Classroom.findByIdAndUpdate(
          staff.classroom,
          { teacher: null },
          { session },
        );
      }

      if (classroom) {
        await Classroom.findByIdAndUpdate(
          classroom,
          { teacher: staff.userId },
          { session },
        );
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

    res.json({ success: true, message: "Staff updated successfully" });
  } catch (err) {
    try {
      await session.abortTransaction();
    } catch (e) {}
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
    if (!staff) throw new ApiError(404, "Staff not found");

    if (staff.classroom) {
      await Classroom.findByIdAndUpdate(
        staff.classroom,
        { teacher: null },
        { session },
      );
    }

    await StaffProfile.deleteOne({ _id: staff._id }, { session });
    await User.deleteOne({ _id: staff.userId }, { session });
    await Tenant.updateOne(
      { _id: req.tenantId },
      { $inc: { "currentCounts.staff": -1 } },
      { session },
    );
    await session.commitTransaction();
    session.endSession();

    res.json({ success: true, message: "Staff deleted successfully" });
  } catch (err) {
    try {
      await session.abortTransaction();
    } catch (e) {}
    session.endSession();
    next(err);
  }
};

exports.markStaffAttendance = async (req, res, next) => {
  try {
    const { staffId, date, status, notes } = req.body;

    if (!staffId || !date || !status) {
      throw new ApiError(400, "staffId, date, and status are required");
    }

    if (!["present", "absent"].includes(status)) {
      throw new ApiError(400, "Invalid attendance status");
    }

    // verify staff exists
    const staff = await StaffProfile.findOne({
      _id: staffId,
      tenantId: req.tenantId,
    });

    if (!staff) {
      throw new ApiError(404, "Staff not found");
    }

    const attendance = await StaffAttendance.findOneAndUpdate(
      {
        tenantId: req.tenantId,
        staffId,
        date: new Date(date),
      },
      {
        status,
        notes,
        markedBy: req.user._id, // admin
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      },
    );

    res.json({
      success: true,
      message: `Staff marked ${status}`,
      data: attendance,
    });
  } catch (err) {
    next(err);
  }
};
