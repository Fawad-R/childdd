const Appointment = require('../../models/Appointment');
const TenantNotificationService  = require('../../services/tenant.notification.service');
// const TenantNotificationService  = require('../../services/notification.service');
// const notificationService = require('../../services/tenant.notification.service');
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
      { status, responseMessage, approvedBy: req.user._id },
      { new: true }
    ).populate('requestedBy', 'profile role');

    console.log('requestedBy._id:', appointment?.requestedBy?._id);
    console.log('requestedBy.role:', appointment?.requestedBy?.role);

    if (appointment?.requestedBy) {
      try {
        const notif = await TenantNotificationService.sendToUser(
          appointment.requestedBy._id,
          appointment.requestedBy.role || 'parent',
          {
            title: status === 'approved' ? 'Appointment Approved' : 'Appointment Declined',
            message: `Your appointment has been ${status}. ${responseMessage || ''}`,
            category: 'appointment',
            type: status === 'approved' ? 'success' : 'error',
            relatedEntity: {
              entityType: 'Appointment',
              entityId: appointment._id
            },
          }
        );
        console.log('Notification created:', JSON.stringify(notif)); // ← see what was saved
      } catch (notifError) {
        console.error('Notification FAILED:', notifError.message, notifError); // ← full error
      }
    }

    res.json({ success: true, data: appointment });
  } catch (err) { 
    console.error('respondAppointment ERROR:', err);
    next(err); 
  }
};