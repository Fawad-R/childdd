const TimeTracking = require('../../models/TimeTracking');
// const moment = require('moment');
const ApiError = require('../../utils/ApiError');

// ======================= CLOCK IN =======================
const moment = require("moment-timezone");

exports.clockIn = async (req, res, next) => {
  try {
    const user = req.user;
    const { method = "manual", location } = req.body;

    const startOfDay = moment().tz("Asia/Karachi").startOf("day").toDate();
    const endOfDay = moment().tz("Asia/Karachi").endOf("day").toDate();

    let record = await TimeTracking.findOne({
      tenantId: user.tenantId,
      userId: user._id,
      date: { $gte: startOfDay, $lte: endOfDay }
    });

    if (record?.clockIn?.time) {
      return next(new ApiError(400, "Already clocked in today"));
    }

    if (!record) {
      record = new TimeTracking({
        tenantId: user.tenantId,
        userId: user._id,
        date: startOfDay
      });
    }

    // Build clockIn object safely
    record.clockIn = {
      time: new Date(),
      method
    };

    if (location) {
      record.clockIn.location = location;
    }

    record.attendanceStatus = "present";
    record.markedByAdmin = false;

    await record.save();

    res.json({
      success: true,
      data: record
    });

  } catch (err) {
    next(err);
  }
};
// ======================= CLOCK OUT =======================
// exports.clockOut = async (req, res, next) => {
//   try {
//     const user = req.user;
//     const { method = 'manual', location } = req.body;

//     const today = moment().startOf('day').toDate();
//     console.log('record tenantId',user.tenantId)
//     console.log('record userId',user._id)
//     console.log('record todat',today)
//     const record = await TimeTracking.findOne({
//       tenantId: user.tenantId,
//       userId: user._id,
//       date: today,
//     });
//     console.log('record heck',record)
//     if (!record || !record.clockIn?.time) {
//       return next(new ApiError(400, 'You must clock in first'));
//     }

//     if (record.clockOut?.time) {
//       return next(new ApiError(400, 'Already clocked out'));
//     }

//     record.clockOut = {
//       time: new Date(),
//       method,
//       location,
//     };

//     const start = moment(record.clockIn.time);
//     const end = moment(record.clockOut.time);
//     const hours = end.diff(start, 'minutes') / 60;

//     record.totalHours = Number(hours.toFixed(2));
//     record.overtime = record.totalHours > 8
//       ? Number((record.totalHours - 8).toFixed(2))
//       : 0;

//     await record.save();

//     res.json({ success: true, data: record });
//   } catch (err) {
//     next(err);
//   }
// };


exports.clockOut = async (req, res, next) => {
  try {
    const user = req.user;
    const { method = 'manual', location } = req.body;

    // Change this to the client's timezone (US Eastern Time)
    const userTimezone = "America/New_York";

    const today = moment().tz(userTimezone).startOf('day').toDate();
    const endOfDay = moment().tz(userTimezone).endOf('day').toDate();

    const record = await TimeTracking.findOne({
      tenantId: user.tenantId,
      userId: user._id,
      date: { $gte: today, $lte: endOfDay },
    });

    if (!record || !record.clockIn?.time) {
      return next(new ApiError(400, 'You must clock in first'));
    }

    if (record.clockOut?.time) {
      return next(new ApiError(400, 'Already clocked out'));
    }

    record.clockOut = {
      time: new Date(), // keep UTC
      method,
      location,
    };

    const start = moment(record.clockIn.time);
    const end = moment(record.clockOut.time);
    const hours = end.diff(start, 'minutes') / 60;

    record.totalHours = Number(hours.toFixed(2));
    record.overtime = record.totalHours > 8
      ? Number((record.totalHours - 8).toFixed(2))
      : 0;

    await record.save();

    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};
// ======================= GET TIMESHEET =======================
exports.getTimesheet = async (req, res, next) => {
  try {
    const user = req.user;
    const { month, year } = req.query;

    const startDate = month && year
      ? moment(`${year}-${month}-01`).startOf('month').toDate()
      : moment().startOf('month').toDate();

    const endDate = moment(startDate).endOf('month').toDate();

    const records = await TimeTracking.find({
      tenantId: user.tenantId,
      userId: user._id,
      date: { $gte: startDate, $lte: endDate },
    }).sort({ date: -1 });

    res.json({ success: true, data: records });
  } catch (err) {
    next(err);
  }
};

exports.getTimesheetLast40Days = async (req, res, next) => {
  try {
    const user = req.user;

    // Today end
    const endDate = moment().endOf("day").toDate();

    // 40 days before today start
    const startDate = moment()
      .subtract(40, "days")
      .startOf("day")
      .toDate();

    const records = await TimeTracking.find({
      tenantId: user.tenantId,
      userId: user._id,
      date: { $gte: startDate, $lte: endDate },
    }).sort({ date: -1 });

    res.json({
      success: true,
      data: records,
    });
  } catch (err) {
    next(err);
  }
};


exports.getTimesheetAdmin = async (req, res, next) => {
  try {
    const user = req.user;
    const { month, year,userId } = req.query;

    const startDate = month && year
      ? moment(`${year}-${month}-01`).startOf('month').toDate()
      : moment().startOf('month').toDate();

    const endDate = moment(startDate).endOf('month').toDate();


    console.log("Fetching timesheet for req.query:", req.query);
    console.log("Fetching timesheet for:", user);
    const records = await TimeTracking.find({
      tenantId: user.tenantId,
      userId: userId,
      date: { $gte: startDate, $lte: endDate },
    }).sort({ date: -1 });
    console.log("Fetching timesheet for records:", records);

    res.json({ success: true, data: records });
  } catch (err) {
    next(err);
  }
};

exports.getTimesheetAll = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const { startDate, endDate } = req.query;

    const start = startDate
      ? moment(startDate).startOf('day').toDate()
      : moment().startOf('day').toDate();

    const end = endDate
      ? moment(endDate).endOf('day').toDate()
      : moment().endOf('day').toDate();

    const records = await TimeTracking.find({
      tenantId,
      // date: { $gte: start, $lte: end }
    }).populate('userId', 'name');

    res.json({ success: true, data: records });
  } catch (err) {
    next(err);
  }
};


// ======================= DELETE =======================
exports.deleteTimesheet = async (req, res, next) => {
  try {
    const record = await TimeTracking.findOneAndDelete({
      _id: req.params.id,
      tenantId: req.user.tenantId,
    });

    if (!record) {
      return next(new ApiError(404, 'Timesheet record not found'));
    }

    res.json({ success: true, message: 'Deleted successfully' });
  } catch (err) {
    next(err);
  }
};
