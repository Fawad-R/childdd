const express = require('express');
const router = express.Router();
const incidentController = require('../../controllers/staff/incident.controller');
// const { authMiddleware } = require('../../middlewares/auth');

// router.use(authMiddleware);

router.post('/', incidentController.createIncident);          // Create
router.get('/', incidentController.getIncidents);            // List / Filter
router.get('/:id', incidentController.getIncidentById);      // Get single
router.put('/:id', incidentController.updateIncident);       // Update
router.delete('/:id', incidentController.deleteIncident);    // Delete

module.exports = router;
