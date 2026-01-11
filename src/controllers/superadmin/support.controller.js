// controllers/superadmin/support.controller.js
const SupportTicket = require('../../models/SupportTicket');
const ErrorLog = require('../../models/ErrorLog');
const ApiError = require('../../utils/ApiError');

// ==============================
// CREATE SUPPORT TICKET
// ==============================
exports.createTicket = async (req, res, next) => {
  try {
    const { tenantId, issue, description, priority } = req.body;
    if (!tenantId || !issue) return next(new ApiError(400, "tenantId and issue are required"));

    const ticket = await SupportTicket.create({
      tenantId,
      submittedBy: req.user._id,
      issue,
      description,
      priority
    });

    res.status(201).json({ success: true, message: 'Ticket created', data: ticket });
  } catch (err) {
    next(err);
  }
};

// ==============================
// GET ALL TICKETS
// ==============================
exports.getAllTickets = async (req, res, next) => {
  try {
    const { tenantId, status, priority, page = 1, limit = 20, search } = req.query;
    const query = {};
    if (tenantId) query.tenantId = tenantId;
    if (status) query.status = status;
    if (priority) query.priority = priority;
    if (search) query.issue = { $regex: search, $options: 'i' };

    const tickets = await SupportTicket.find(query)
      .populate('tenantId', 'name location')
      .populate('submittedBy', 'profile.email profile.firstName profile.lastName')
      .populate('assignedTo', 'profile.firstName profile.lastName email')
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit);

    const total = await SupportTicket.countDocuments(query);

    res.json({ success: true, data: { tickets, pagination: { total, totalPages: Math.ceil(total / limit), currentPage: Number(page) } } });
  } catch (err) {
    next(err);
  }
};

// ==============================
// GET SINGLE TICKET
// ==============================
exports.getTicketById = async (req, res, next) => {
  try {
    const ticket = await SupportTicket.findById(req.params.id)
      .populate('tenantId', 'name location')
      .populate('submittedBy', 'profile.email profile.firstName profile.lastName')
      .populate('assignedTo', 'profile.firstName profile.lastName email');

    if (!ticket) return next(new ApiError(404, "Ticket not found"));

    res.json({ success: true, data: ticket });
  } catch (err) {
    next(err);
  }
};

// ==============================
// UPDATE TICKET STATUS
// ==============================
exports.updateTicketStatus = async (req, res, next) => {
  try {
    const { status, assignedTo, resolvedAt } = req.body;
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return next(new ApiError(404, "Ticket not found"));

    if (status) ticket.status = status;
    if (assignedTo) ticket.assignedTo = assignedTo;
    if (resolvedAt) ticket.resolvedAt = resolvedAt;

    await ticket.save();

    res.json({ success: true, message: "Ticket updated", data: ticket });
  } catch (err) {
    next(err);
  }
};

// ==============================
// CREATE ERROR LOG
// ==============================
exports.createErrorLog = async (req, res, next) => {
  try {
    const { tenantId, message, severity } = req.body;
    if (!tenantId || !message) return next(new ApiError(400, "tenantId and message are required"));

    const log = await ErrorLog.create({ tenantId, message, severity });
    res.status(201).json({ success: true, message: 'Error logged', data: log });
  } catch (err) {
    next(err);
  }
};

// ==============================
// GET ERROR LOGS
// ==============================
exports.getErrorLogs = async (req, res, next) => {
  try {
    const { tenantId, severity, page = 1, limit = 20 } = req.query;
    const query = {};
    if (tenantId) query.tenantId = tenantId;
    if (severity) query.severity = severity;

    const logs = await ErrorLog.find(query)
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit);

    const total = await ErrorLog.countDocuments(query);

    res.json({ success: true, data: { logs, pagination: { total, totalPages: Math.ceil(total / limit), currentPage: Number(page) } } });
  } catch (err) {
    next(err);
  }
};
