const express = require('express');
const router = express.Router();
const incidentController = require('../../controllers/parent/incident.controller');


router.get('/', incidentController.parentGetIncidents);
router.get('/:id', incidentController.parentGetIncidentsByChild);
router.get('/child/:id', incidentController.parentGetIncidentById);

module.exports = router;
