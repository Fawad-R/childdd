const mongoose = require("mongoose");
const Enrollment = require("../../models/Enrollment");
const ApiError = require("../../utils/ApiError");

// ===============================
// CREATE ENROLLMENT
// ===============================
exports.createEnrollment = async (req, res, next) => {
  try {
    const {
      tenantId,
      childId,
      preferredStartDate,
      program,
      additionalNotes
    } = req.body;

    if (!tenantId) return next(new ApiError(400, "tenantId is required"));
    if (!childId) return next(new ApiError(400, "childId is required"));

    const enrollment = await Enrollment.create({
      tenantId,
      childId,
      preferredStartDate,
      program,
      additionalNotes,
      submittedBy: req.user._id,   // Parent
      status: "submitted"
    });

    res.status(201).json({
      success: true,
      message: "Enrollment submitted successfully",
      data: enrollment
    });

  } catch (err) {
    next(err);
  }
};

// ===============================
// GET ALL ENROLLMENTS
// ===============================
exports.getAllEnrollments = async (req, res, next) => {
  try {
    const { tenantId } = req.query;

    if (!tenantId) return next(new ApiError(400, "tenantId required"));

    const enrollments = await Enrollment.find({ tenantId })
      .populate("childId", "firstName lastName age")
      .populate("submittedBy", "name email")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: enrollments.length,
      data: enrollments
    });

  } catch (err) {
    next(err);
  }
};

// ===============================
// GET SINGLE ENROLLMENT BY ID
// ===============================
exports.getEnrollmentById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const enrollment = await Enrollment.findById(id)
      .populate("childId", "firstName lastName age")
      .populate("submittedBy", "name email");

    if (!enrollment) return next(new ApiError(404, "Enrollment not found"));

    res.json({
      success: true,
      data: enrollment
    });

  } catch (err) {
    next(err);
  }
};

// ===============================
// UPDATE ENROLLMENT BEFORE REVIEW
// ===============================
exports.updateEnrollment = async (req, res, next) => {
  try {
    const { id } = req.params;

    const enrollment = await Enrollment.findById(id);
    if (!enrollment) return next(new ApiError(404, "Enrollment not found"));

    // Prevent editing after review
    if (["approved", "rejected", "waitlist"].includes(enrollment.status)) {
      return next(new ApiError(400, "Cannot modify enrollment after review"));
    }

    Object.assign(enrollment, req.body);

    await enrollment.save();

    res.json({
      success: true,
      message: "Enrollment updated",
      data: enrollment
    });

  } catch (err) {
    next(err);
  }
};

// ===============================
// DELETE ENROLLMENT
// ===============================
exports.deleteEnrollment = async (req, res, next) => {
  try {
    const { id } = req.params;

    const deleted = await Enrollment.findByIdAndDelete(id);
    if (!deleted) return next(new ApiError(404, "Enrollment not found"));

    res.json({
      success: true,
      message: "Enrollment deleted"
    });

  } catch (err) {
    next(err);
  }
};

// ===============================
// UPDATE STATUS (ADMIN USE LATER)
// ===============================
exports.updateEnrollmentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const allowed = ["under-review", "approved", "rejected", "waitlist", "withdrawn"];
    if (!allowed.includes(status)) {
      return next(new ApiError(400, "Invalid status"));
    }

    const enrollment = await Enrollment.findById(id);
    if (!enrollment) return next(new ApiError(404, "Enrollment not found"));

    enrollment.status = status;
    enrollment.reviewedBy = req.user._id;
    enrollment.reviewedAt = new Date();

    await enrollment.save();

    res.json({
      success: true,
      message: "Enrollment status updated",
      data: enrollment
    });

  } catch (err) {
    next(err);
  }
};
