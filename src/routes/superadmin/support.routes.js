// routes/support.routes.js
const express = require('express');
const router = express.Router();
const supportController = require('../../controllers/superadmin/support.controller');
const { authenticate } = require('../../middlewares/auth');
const { authorize } = require('../../middlewares/roleCheck');

// Apply authentication to all routes
router.use(authenticate);

// ===== SUPPORT TICKETS =====

// Stats (super admin only)
router.get('/stats', 
  authorize('superadmin'), 
  supportController.getSupportStats
);

// Create ticket (any authenticated user can create)
router.post('/tickets', 
  supportController.createTicket
);

// Get all tickets (super admin only)
router.get('/tickets', 
  authorize('superadmin'), 
  supportController.getAllTickets
);

// Get single ticket
router.get('/tickets/:id', 
  supportController.getTicketById
);

// Update ticket status (super admin only)
router.patch('/tickets/:id', 
  authorize('superadmin'), 
  supportController.updateTicketStatus
);

// Delete ticket (super admin only)
router.delete('/tickets/:id', 
  authorize('superadmin'), 
  supportController.deleteTicket
);

// ===== ERROR LOGS =====

// Get error logs (super admin only)
router.get('/error-logs', 
  authorize('superadmin'), 
  supportController.getErrorLogs
);

// Mark error as resolved (super admin only)
router.patch('/error-logs/:id/resolve', 
  authorize('superadmin'), 
  supportController.resolveError
);

module.exports = router;