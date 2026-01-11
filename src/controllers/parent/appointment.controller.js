const Appointment = require('../../models/Appointment');

exports.createAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.create({
      ...req.body,
      requestedBy: req.user._id,
      tenantId: req.tenantId
    });
    res.status(201).json({ success: true, data: appointment });
  } catch (err) { next(err); }
};

exports.getAppointments = async (req, res, next) => {
  try {
    const { status, type } = req.query;
    const query = { tenantId: req.tenantId };

    if (status) query.status = status;
    if (type) query.type = type;

    const appointments = await Appointment.find(query)
      .populate('requestedBy', 'profile')
      .populate('approvedBy', 'profile')
      .populate('childId', 'profile')
      .sort({ preferredDate: 1 });

    res.json({ success: true, data: appointments });
  } catch (err) { next(err); }
};

exports.getAppointmentById = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id)
      .populate('requestedBy', 'profile')
      .populate('approvedBy', 'profile')
      .populate('childId', 'profile');

    if (!appointment) return res.status(404).json({ success: false, message: 'Appointment not found' });
    res.json({ success: true, data: appointment });
  } catch (err) { next(err); }
};

exports.updateAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ success: true, data: appointment });
  } catch (err) { next(err); }
};

exports.deleteAppointment = async (req, res, next) => {
  try {
    await Appointment.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Appointment deleted' });
  } catch (err) { next(err); }
};

exports.respondAppointment = async (req, res, next) => {
  try {
    const { status, responseMessage } = req.body;
    const appointment = await Appointment.findByIdAndUpdate(
      req.params.id,
      {
        status,
        responseMessage,
        approvedBy: req.user._id
      },
      { new: true }
    );

    res.json({ success: true, data: appointment });
  } catch (err) { next(err); }
};
