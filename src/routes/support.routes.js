// routes/support.routes.js
const express = require('express');
const router = express.Router();
const supportController = require('../controllers/superadmin/support.controller');
const { authenticate } = require('../middlewares/auth');
const { authorize } = require('../middlewares/roleCheck');

// Apply authentication to all routes
router.use(authenticate);

// Create ticket (any authenticated user can create)
router.post('/tickets', 
  supportController.createTicket
);

// GET MY TICKETS
router.get('/my-tickets', supportController.getMyTickets);



module.exports = router;