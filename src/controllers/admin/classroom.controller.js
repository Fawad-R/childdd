// controllers/admin/staff.controller.js
const  StaffProfile  = require('../../models/Staff');
const  Classroom  = require('../../models/Classroom');
const User = require('../../models/User');
const Tenant = require('../../models/Tenant');
const mongoose = require('mongoose');
const ApiError = require('../../utils/ApiError');

exports.createClassroom = async (req, res, next) => {
  const { title, grade, teacher } = req.body;

  if (!title) throw new ApiError(400, 'Title is required');

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const classroom = await Classroom.create([{
      tenantId: req.tenantId,
      title,
      grade,
      teacher: null
    }], { session });

    const classId = classroom[0]._id;

    // Assign teacher if exists
    if (teacher) {
      const staff = await StaffProfile.findOne({ userId: teacher }).session(session);
      if (!staff) throw new ApiError(404, 'Teacher not found');

      if (staff.classroom) {
        await Classroom.findByIdAndUpdate(staff.classroom, { teacher: null }, { session });
      }

      await StaffProfile.findOneAndUpdate(
        { userId: teacher },
        { classroom: classId },
        { session }
      );

      await Classroom.findByIdAndUpdate(classId, { teacher }, { session });
    }

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({ success: true, data: classroom[0] });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    next(err);
  }
};


exports.getAllClassrooms = async (req, res, next) => {
  try {
    const data = await Classroom.find({ tenantId: req.tenantId })
      .populate('teacher', 'email profile')
      .sort({ createdAt: -1 });

    res.json({ success: true, data });

  } catch (err) {
    next(err);
  }
};
exports.getClassroomById = async (req, res, next) => {
  try {
    const data = await Classroom.findOne({
      _id: req.params.id,
      tenantId: req.tenantId
    }).populate('teacher', 'email profile');

    if (!data) return next(new ApiError(404, 'Classroom not found'));

    res.json({ success: true, data });

  } catch (err) {
    next(err);
  }
};


exports.updateClassroom = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { title, grade, teacher } = req.body;

    const classroom = await Classroom.findOne({
      _id: req.params.id,
      tenantId: req.tenantId
    }).session(session);

    if (!classroom) throw new ApiError(404, 'Classroom not found');

    // unassign old
    if (classroom.teacher && classroom.teacher.toString() !== teacher) {
      await StaffProfile.findOneAndUpdate(
        { userId: classroom.teacher },
        { classroom: null },
        { session }
      );
    }

    // assign new
    if (teacher) {
      await StaffProfile.findOneAndUpdate(
        { userId: teacher },
        { classroom: classroom._id },
        { session }
      );
    }

    classroom.title = title || classroom.title;
    classroom.grade = grade || classroom.grade;
    classroom.teacher = teacher || null;

    await classroom.save({ session });
    await session.commitTransaction();
    session.endSession();

    res.json({ success: true, message: 'Classroom updated successfully' });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    next(err);
  }
};

exports.deleteClassroom = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const classroom = await Classroom.findOne({ _id: req.params.id }).session(session);
    if (!classroom) throw new ApiError(404, 'Classroom not found');

    if (classroom.teacher) {
      await StaffProfile.findOneAndUpdate(
        { userId: classroom.teacher },
        { classroom: null },
        { session }
      );
    }

    await Classroom.deleteOne({ _id: req.params.id }, { session });

    await session.commitTransaction();
    session.endSession();
    res.json({ success: true, message: 'Classroom deleted' });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    next(err);
  }
};
