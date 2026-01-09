// routes/parent/enrollment.routes.js
const express = require('express');
const router = express.Router();
const enrollmentController = require('../../controllers/parent/enrollment.controller');

router.post('/apply', enrollmentController.submitApplication);
router.get('/applications', enrollmentController.getMyApplications);
router.get('/applications/:id', enrollmentController.getApplicationDetails);

module.exports = router;