const express = require('express');
const router = express.Router();
const incidentController = require('../../controllers/staff/incident.controller');

// const { authMiddleware } = require('../../middlewares/auth');

// router.use(authMiddleware);

// Create incident
router.post('/', incidentController.createIncident);

// Get all incidents with filters & pagination
router.get('/', incidentController.getAllIncidents);

// Get single incident
router.get('/:id', incidentController.getIncidentById);

// Update incident
router.put('/:id', incidentController.updateIncident);

// Delete incident
router.delete('/:id', incidentController.deleteIncident);


/**
 * PARENT ENDPOINTS
 */

// Get incidents for a single child (parents)
router.get('/child/:childId', incidentController.getIncidentsByChild);

// Get all incidents for my children (parent dashboard)
// router.get('/my/children', incidentController.getMyChildrenIncidents);

module.exports = router;
