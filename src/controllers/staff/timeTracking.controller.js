const TimeTracking = require('../../models/TimeTracking');
const User = require('../../models/User');
const moment = require('moment');

// Clock In
exports.clockIn = async (req, res, next) => {
  try {
    const { userId, method, location } = req.body;
    const today = moment().startOf('day').toDate();

    // Check if already clocked in
    let record = await TimeTracking.findOne({ userId, date: today, tenantId: req.tenantId });
    if (record && record.clockIn) {
      return res.status(400).json({ success: false, message: 'Already clocked in today' });
    }

    if (!record) {
      record = new TimeTracking({ userId, tenantId: req.tenantId, date: today });
    }

    record.clockIn = { time: new Date(), method, location };
    await record.save();

    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

// Clock Out
exports.clockOut = async (req, res, next) => {
  try {
    const { userId, method, location } = req.body;
    const today = moment().startOf('day').toDate();

    const record = await TimeTracking.findOne({ userId, date: today, tenantId: req.tenantId });
    if (!record || !record.clockIn) {
      return res.status(400).json({ success: false, message: 'You must clock in first' });
    }

    record.clockOut = { time: new Date(), method, location };

    // Calculate total hours and overtime
    const start = moment(record.clockIn.time);
    const end = moment(record.clockOut.time);
    const duration = moment.duration(end.diff(start));

    record.totalHours = parseFloat((duration.asHours()).toFixed(2)); // total hours in decimal
    record.overtime = record.totalHours > 8 ? parseFloat((record.totalHours - 8).toFixed(2)) : 0;

    await record.save();

    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

// Get Timesheet History (filter by month)
exports.getTimesheet = async (req, res, next) => {
  try {
    const { userId, month, year } = req.query;

    if (!userId) return res.status(400).json({ success: false, message: 'userId is required' });

    let startDate = month && year ? new Date(`${year}-${month}-01`) : moment().startOf('month').toDate();
    let endDate = month && year ? moment(startDate).endOf('month').toDate() : moment().endOf('month').toDate();

    const records = await TimeTracking.find({
      userId,
      tenantId: req.tenantId,
      date: { $gte: startDate, $lte: endDate }
    }).sort({ date: -1 });

    res.json({ success: true, data: records });
  } catch (err) {
    next(err);
  }
};

// Delete a timesheet entry
exports.deleteTimesheet = async (req, res, next) => {
  try {
    const record = await TimeTracking.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!record) return res.status(404).json({ success: false, message: 'Timesheet record not found' });

    res.json({ success: true, message: 'Timesheet entry deleted successfully' });
  } catch (err) {
    next(err);
  }
};
