// routes/superadmin/support.routes.js
const express = require('express');
const router = express.Router();
const supportController = require('../../controllers/superadmin/support.controller');

router.post('/', supportController.createTicket);
router.get('/', supportController.getAllTickets);
router.get('/:id', supportController.getTicketById);
router.patch('/:id', supportController.updateTicketStatus);

router.post('/logs', supportController.createErrorLog);
router.get('/logs', supportController.getErrorLogs);

module.exports = router;
