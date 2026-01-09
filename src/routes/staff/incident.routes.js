
// routes/staff/incident.routes.js
const express = require('express');
const router = express.Router();
const incidentController = require('../../controllers/staff/incident.controller');

router.get('/', incidentController.getAllIncidents);
router.get('/:id', incidentController.getIncidentById);
router.post('/', incidentController.createIncident);
router.put('/:id', incidentController.updateIncident);
router.post('/:id/notify', incidentController.notifyParent);

module.exports = router;