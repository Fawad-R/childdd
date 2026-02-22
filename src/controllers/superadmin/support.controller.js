// controllers/superadmin/support.controller.js
const SupportTicket = require('../../models/SupportTicket');
const ErrorLog = require('../../models/ErrorLog');
const ApiError = require('../../utils/ApiError');
const TenantNotificationService = require('../../services/tenant.notification.service');

// ==============================
// SUPPORT TICKET STATS
// ==============================
exports.getSupportStats = async (req, res, next) => {
  try {
    const [openTickets, inProgressTickets, resolvedToday, avgResponseTime] = await Promise.all([
      SupportTicket.countDocuments({ status: 'Open' }),
      SupportTicket.countDocuments({ status: 'In Progress' }),
      SupportTicket.countDocuments({
        status: 'Resolved',
        resolvedAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) }
      }),
      calculateAvgResponseTime()
    ]);

    res.json({
      success: true,
      data: {
        openTickets,
        inProgressTickets,
        resolvedToday,
        avgResponseTime: avgResponseTime ? `${avgResponseTime.toFixed(1)}h` : 'N/A'
      }
    });
  } catch (err) {
    next(err);
  }
};

// Helper function to calculate average response time
async function calculateAvgResponseTime() {
  const tickets = await SupportTicket.find({
    status: { $in: ['Resolved', 'Closed'] },
    resolvedAt: { $exists: true }
  }).select('createdAt resolvedAt');

  if (tickets.length === 0) return null;

  const totalHours = tickets.reduce((sum, ticket) => {
    const hours = (ticket.resolvedAt - ticket.createdAt) / (1000 * 60 * 60);
    return sum + hours;
  }, 0);

  return totalHours / tickets.length;
}

// ==============================
// CREATE SUPPORT TICKET
// ==============================
exports.createTicket = async (req, res, next) => {
  try {
    const { tenantId, issue, description, priority } = req.body;
    
    if (!issue) {
      return next(new ApiError(400, "Issue description is required"));
    }

    const ticket = await SupportTicket.create({
      tenantId: tenantId || req.user.tenantId,
      submittedBy: req.user._id,
      issue,
      description,
      priority: priority || 'Medium'
    });

    const populatedTicket = await SupportTicket.findById(ticket._id)
      .populate('tenantId', 'name location')
      .populate('submittedBy', 'name email');

  await TenantNotificationService.notifySupportTicket(
      ticket._id,
      tenantId,
      ticket.issue
    );

    res.status(201).json({ 
      success: true, 
      message: 'Support ticket created successfully', 
      data: populatedTicket 
    });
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
      .populate('submittedBy', 'name email')
      .populate('assignedTo', 'name email')
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit);

    const total = await SupportTicket.countDocuments(query);

    // Format for frontend
    const formattedTickets = tickets.map(ticket => ({
      id: ticket._id,
      tenant: ticket.tenantId?.name || 'Unknown',
      issue: ticket.issue,
      description: ticket.description,
      priority: ticket.priority,
      status: ticket.status,
      created: getTimeAgo(ticket.createdAt),
      submittedBy: ticket.submittedBy?.name || 'Unknown',
      assignedTo: ticket.assignedTo?.name || 'Unassigned'
    }));

    res.json({ 
      success: true, 
      data: formattedTickets,
      pagination: { 
        total, 
        totalPages: Math.ceil(total / limit), 
        currentPage: Number(page) 
      } 
    });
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
      .populate('submittedBy', 'name email')
      .populate('assignedTo', 'name email');

    if (!ticket) {
      return next(new ApiError(404, "Ticket not found"));
    }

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
    const { status, assignedTo } = req.body;
    
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) {
      return next(new ApiError(404, "Ticket not found"));
    }

    if (status) {
      ticket.status = status;
      
      // Auto-set resolvedAt when status changes to Resolved or Closed
      if ((status === 'Resolved' || status === 'Closed') && !ticket.resolvedAt) {
        ticket.resolvedAt = new Date();
      }
    }
    
    if (assignedTo) {
      ticket.assignedTo = assignedTo;
    }

    await ticket.save();

    const updatedTicket = await SupportTicket.findById(ticket._id)
      .populate('tenantId', 'name')
      .populate('assignedTo', 'name email');

    res.json({ 
      success: true, 
      message: "Ticket updated successfully", 
      data: updatedTicket 
    });
  } catch (err) {
    next(err);
  }
};

// ==============================
// DELETE TICKET
// ==============================
exports.deleteTicket = async (req, res, next) => {
  try {
    const ticket = await SupportTicket.findByIdAndDelete(req.params.id);
    
    if (!ticket) {
      return next(new ApiError(404, "Ticket not found"));
    }

    res.json({ 
      success: true, 
      message: "Ticket deleted successfully" 
    });
  } catch (err) {
    next(err);
  }
};

// ==============================
// GET ERROR LOGS
// ==============================
exports.getErrorLogs = async (req, res, next) => {
  try {
    const { tenantId, severity, resolved, page = 1, limit = 20 } = req.query;
    
    const query = {};
    if (tenantId) query.tenantId = tenantId;
    if (severity) query.severity = severity;
    if (resolved !== undefined) query.resolved = resolved === 'true';

    const logs = await ErrorLog.find(query)
      .populate('tenantId', 'name')
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((page - 1) * limit);

    const total = await ErrorLog.countDocuments(query);

    // Format for frontend
    const formattedLogs = logs.map(log => ({
      id: log._id,
      tenant: log.tenantId?.name || 'System',
      error: log.message,
      endpoint: log.endpoint,
      method: log.method,
      statusCode: log.statusCode,
      time: getTimeAgo(log.createdAt),
      severity: log.severity,
      resolved: log.resolved,
      user: log.user?.name || 'Unknown'
    }));

    res.json({ 
      success: true, 
      data: formattedLogs,
      pagination: { 
        total, 
        totalPages: Math.ceil(total / limit), 
        currentPage: Number(page) 
      } 
    });
  } catch (err) {
    next(err);
  }
};

// ==============================
// MARK ERROR AS RESOLVED
// ==============================
exports.resolveError = async (req, res, next) => {
  try {
    const errorLog = await ErrorLog.findById(req.params.id);
    
    if (!errorLog) {
      return next(new ApiError(404, "Error log not found"));
    }

    errorLog.resolved = true;
    errorLog.resolvedAt = new Date();
    errorLog.resolvedBy = req.user._id;
    
    await errorLog.save();

    res.json({ 
      success: true, 
      message: "Error marked as resolved" 
    });
  } catch (err) {
    next(err);
  }
};

exports.getMyTickets = async (req, res, next) => {
  try {
    const tickets = await SupportTicket.find({
      submittedBy: req.user._id
    })
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: tickets
    });
  } catch (err) {
    next(err);
  }
};


// Helper function
function getTimeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  
  const intervals = {
    year: 31536000,
    month: 2592000,
    week: 604800,
    day: 86400,
    hour: 3600,
    minute: 60
  };
  
  for (const [unit, secondsInUnit] of Object.entries(intervals)) {
    const interval = Math.floor(seconds / secondsInUnit);
    if (interval >= 1) {
      return `${interval} ${unit}${interval > 1 ? 's' : ''} ago`;
    }
  }
  
  return 'Just now';
}