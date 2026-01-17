const Attendance = require('../../models/Attendance');
const Child = require('../../models/Child');
const ApiError = require('../../utils/ApiError');

// Create Attendance (for one child or multiple)
exports.createAttendance = async (req, res, next) => {
  try {
    const { childId, date, status, checkIn, checkOut, notes } = req.body;

    if (!childId || !date || !status) {
      return res.status(400).json({ success: false, message: 'childId, date, and status are required' });
    }

    const attendance = await Attendance.create({
      tenantId: req.tenantId,
      childId,
      date,
      status,
      checkIn,
      checkOut,
      notes
    });

    res.status(201).json({ success: true, data: attendance });
  } catch (err) {
    next(err);
  }
};

// Get Attendance for a Classroom or Child
exports.getAttendance = async (req, res, next) => {
  try {
    const { childId, classroomId, date } = req.query;

    const query = { tenantId: req.tenantId };
    if (childId) query.childId = childId;
    if (date) query.date = new Date(date);

    // If classroomId is provided, get all children in that classroom
    if (classroomId) {
      const children = await Child.find({ 'classroom.current': classroomId, tenantId: req.tenantId }).select('_id');
      query.childId = { $in: children.map(c => c._id) };
    }

    const attendanceRecords = await Attendance.find(query)
      .populate('childId', 'profile.firstName profile.lastName')
      .populate('checkIn.recordedBy checkOut.recordedBy', 'profile.firstName profile.lastName')
      .sort({ date: -1 });

    res.json({ success: true, data: attendanceRecords });
  } catch (err) {
    next(err);
  }
};

// Update Attendance
exports.updateAttendance = async (req, res, next) => {
  try {
    const updates = req.body;

    const attendance = await Attendance.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      updates,
      { new: true, runValidators: true }
    );

    if (!attendance) return next(new ApiError(404, 'Attendance not found'));

    res.json({ success: true, data: attendance });
  } catch (err) {
    next(err);
  }
};

// Delete Attendance
exports.deleteAttendance = async (req, res, next) => {
  try {
    const attendance = await Attendance.findOneAndDelete({
      _id: req.params.id,
      tenantId: req.tenantId
    });

    if (!attendance) return next(new ApiError(404, 'Attendance not found'));

    res.json({ success: true, message: 'Attendance deleted successfully' });
  } catch (err) {
    next(err);
  }
};

// Mark All Present (for a classroom and date)
exports.markAllPresent = async (req, res, next) => {
  try {
    const { classroomId, date } = req.body;

    if (!classroomId || !date) {
      return res.status(400).json({ success: false, message: 'classroomId and date are required' });
    }

    const children = await Child.find({ 'classroom.current': classroomId, tenantId: req.tenantId }).select('_id');

    const bulkOps = children.map(c => ({
      updateOne: {
        filter: { childId: c._id, date: new Date(date), tenantId: req.tenantId },
        update: { status: 'present' },
        upsert: true
      }
    }));

    await Attendance.bulkWrite(bulkOps);

    res.json({ success: true, message: 'All children marked as present' });
  } catch (err) {
    next(err);
  }
};

exports.getAttendanceReportData = async ({
  tenantId,
  childIds,
  classroomIds,
  dateRange
}) => {
  const query = {
    tenantId,
    date: {
      $gte: new Date(dateRange.startDate),
      $lte: new Date(dateRange.endDate)
    }
  };

  if (childIds?.length) {
    query.childId = { $in: childIds };
  } else if (classroomIds?.length) {
    const children = await Child.find({
      tenantId,
      "classroom.current": { $in: classroomIds }
    }).select("_id");

    query.childId = { $in: children.map(c => c._id) };
  }

  const records = await Attendance.find(query)
    .populate({
      path: "childId",
      select: "profile.firstName profile.lastName classroom.current",
      populate: {
        path: "classroom.current",
        select: "name"
      }
    })
    .sort({ date: 1 });

  // 📊 Stats (single source of truth)
  const stats = records.reduce(
    (acc, r) => {
      acc.total++;
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    },
    { total: 0 }
  );

  return {
    records,
    stats,
    summary: {
      attendanceRate: stats.total
        ? `${((stats.present || 0) / stats.total * 100).toFixed(2)}%`
        : "0%"
    }
  };
};