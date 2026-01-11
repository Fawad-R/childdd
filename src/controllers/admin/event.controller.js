const Event = require('../../models/Calendar');

exports.createEvent = async (req, res, next) => {
  try {
    const event = await Event.create({
      ...req.body,
      createdBy: req.user._id,
      tenantId: req.tenantId
    });

    res.status(201).json({
      success: true,
      message: "Event created successfully",
      data: event
    });
  } catch (error) {
    next(error);
  }
};

exports.getEvents = async (req, res, next) => {
  try {
    const { type, status, from, to } = req.query;

    const filter = { tenantId: req.tenantId };

    if (type) filter.type = type;
    if (status) filter.status = status;
    if (from && to) filter.startDate = { $gte: new Date(from), $lte: new Date(to) };

    const events = await Event.find(filter)
      .populate('participants.staff', 'profile')
      .populate('participants.children', 'firstName lastName')
      .populate('participants.parents', 'profile')
      .sort({ startDate: 1 });

    res.json({ success: true, data: events });
  } catch (error) {
    next(error);
  }
};

exports.getEventsByMonth = async (req, res, next) => {
  try {
    const { month, year } = req.query;

    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0, 23, 59, 59);

    const events = await Event.find({
      tenantId: req.tenantId,
      startDate: { $gte: start, $lte: end }
    }).sort({ startDate: 1 });

    res.json({ success: true, data: events });
  } catch (error) {
    next(error);
  }
};

exports.getEventById = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id)
      .populate('createdBy', 'profile')
      .populate('participants.staff', 'profile')
      .populate('participants.children')
      .populate('participants.parents');

    if (!event) return next(new ApiError(404, "Event not found"));

    res.json({ success: true, data: event });
  } catch (err) {
    next(err);
  }
};

exports.updateEvent = async (req, res, next) => {
  try {
    const event = await Event.findByIdAndUpdate(req.params.id, req.body, { new: true });

    res.json({ success: true, message: "Event updated", data: event });
  } catch (error) { next(error); }
};

exports.handleRSVP = async (req, res, next) => {
  try {
    const { response } = req.body;

    const event = await Event.findByIdAndUpdate(
      req.params.id,
      {
        $push: {
          rsvps: {
            userId: req.user._id,
            response,
            respondedAt: new Date()
          }
        }
      },
      { new: true }
    );

    res.json({ success: true, message: "RSVP updated", data: event });
  } catch (err) { next(err); }
};

exports.changeStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    const event = await Event.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );

    res.json({ success: true, data: event });
  } catch (err) { next(err); }
};

exports.deleteEvent = async (req, res, next) => {
  try {
    await Event.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: "Event deleted" });
  } catch (err) { next(err); }
};
