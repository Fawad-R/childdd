const TimeTracking = require('../../models/TimeTracking');
const moment = require('moment');
const ApiError = require('../../utils/ApiError');

// ======================= CLOCK IN =======================
exports.clockIn = async (req, res, next) => {
  try {
    const user = req.user;
    const { method = 'manual', location } = req.body;

    const today = moment().startOf('day').toDate();

    let record = await TimeTracking.findOne({
      tenantId: user.tenantId,
      userId: user._id,
      date: today,
    });

    if (record?.clockIn?.time) {
      return next(new ApiError(400, 'Already clocked in today'));
    }

    if (!record) {
      record = new TimeTracking({
        tenantId: user.tenantId,
        userId: user._id,
        date: today,
      });
    }

    record.clockIn = {
      time: new Date(),
      method,
      location,
    };

    await record.save();

    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

// ======================= CLOCK OUT =======================
exports.clockOut = async (req, res, next) => {
  try {
    const user = req.user;
    const { method = 'manual', location } = req.body;

    const today = moment().startOf('day').toDate();

    const record = await TimeTracking.findOne({
      tenantId: user.tenantId,
      userId: user._id,
      date: today,
    });

    if (!record || !record.clockIn?.time) {
      return next(new ApiError(400, 'You must clock in first'));
    }

    if (record.clockOut?.time) {
      return next(new ApiError(400, 'Already clocked out'));
    }

    record.clockOut = {
      time: new Date(),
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
