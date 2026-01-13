// controllers/admin/staff.controller.js
const StaffProfile = require('../../models/Staff');
const Classroom = require('../../models/Classroom');
const mongoose = require('mongoose');
const ApiError = require('../../utils/ApiError');
const Child = require('../../models/Child');

const validateObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

exports.createClassroom = async (req, res, next) => {
  const { title, grade, teacher } = req.body;

  if (!title) return next(new ApiError(400, 'Title is required'));
  if (teacher && !validateObjectId(teacher)) return next(new ApiError(400, 'Invalid teacher ID'));

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const classroom = await Classroom.create(
      [{ tenantId: req.tenantId, title, grade, teacher: null }],
      { session }
    );

    const classId = classroom[0]._id;

    // Assign teacher if provided
    if (teacher) {
      const staff = await StaffProfile.findOne({ userId: teacher }).session(session);
      if (!staff) throw new ApiError(404, 'Teacher not found');

      // Remove teacher from previous classroom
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
    console.error('Error creating classroom:', err);
    next(err instanceof ApiError ? err : new ApiError(500, 'Failed to create classroom'));
  }
};

exports.getAllClassrooms = async (req, res, next) => {
  try {
    const classrooms = await Classroom.find({ tenantId: req.tenantId })
      .sort({ createdAt: -1 })
      .lean();

    const classroomIds = classrooms.map(c => c._id);

    const [studentCounts, staffCounts] = await Promise.all([
      Child.aggregate([
        { $match: { 'classroom.current': { $in: classroomIds } } },
        { $group: { _id: '$classroom.current', count: { $sum: 1 } } }
      ]),
      StaffProfile.aggregate([
        { $match: { classroom: { $in: classroomIds } } },
        { $group: { _id: '$classroom', count: { $sum: 1 } } }
      ])
    ]);

    const studentsMap = Object.fromEntries(
      studentCounts.map(i => [i._id.toString(), i.count])
    );
    const staffMap = Object.fromEntries(
      staffCounts.map(i => [i._id.toString(), i.count])
    );

    const data = classrooms.map(c => ({
      ...c,
      totalStudents: studentsMap[c._id.toString()] || 0,
      totalStaff: staffMap[c._id.toString()] || 0,
    }));

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

exports.getClassroomById = async (req, res, next) => {
  const { id } = req.params;
  if (!validateObjectId(id)) return next(new ApiError(400, 'Invalid classroom ID'));

  try {
    const classroom = await Classroom.findOne({ _id: id, tenantId: req.tenantId })
      .populate('teacher', 'email profile');

    if (!classroom) return next(new ApiError(404, 'Classroom not found'));

    res.json({ success: true, data: classroom });

  } catch (err) {
    console.error('Error fetching classroom:', err);
    next(new ApiError(500, 'Failed to fetch classroom'));
  }
};

exports.updateClassroom = async (req, res, next) => {
  const { title, grade, teacher } = req.body;
  if (teacher && !validateObjectId(teacher)) return next(new ApiError(400, 'Invalid teacher ID'));

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const classroom = await Classroom.findOne({ _id: req.params.id, tenantId: req.tenantId }).session(session);
    if (!classroom) throw new ApiError(404, 'Classroom not found');

    // Unassign old teacher
    if (classroom.teacher && classroom.teacher.toString() !== teacher) {
      await StaffProfile.findOneAndUpdate(
        { userId: classroom.teacher },
        { classroom: null },
        { session }
      );
    }

    // Assign new teacher
    if (teacher) {
      const newTeacher = await StaffProfile.findOne({ userId: teacher }).session(session);
      if (!newTeacher) throw new ApiError(404, 'Teacher not found');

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

    res.json({ success: true, message: 'Classroom updated successfully', data: classroom });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Error updating classroom:', err);
    next(err instanceof ApiError ? err : new ApiError(500, 'Failed to update classroom'));
  }
};

exports.deleteClassroom = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { id } = req.params;
    if (!validateObjectId(id)) throw new ApiError(400, 'Invalid classroom ID');

    const classroom = await Classroom.findOne({ _id: id }).session(session);
    if (!classroom) throw new ApiError(404, 'Classroom not found');

    // Unassign teacher if exists
    if (classroom.teacher) {
      await StaffProfile.findOneAndUpdate(
        { userId: classroom.teacher },
        { classroom: null },
        { session }
      );
    }

    await Classroom.deleteOne({ _id: id }, { session });

    await session.commitTransaction();
    session.endSession();

    res.json({ success: true, message: 'Classroom deleted successfully' });

  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('Error deleting classroom:', err);
    next(err instanceof ApiError ? err : new ApiError(500, 'Failed to delete classroom'));
  }
};
