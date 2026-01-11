const express = require('express');
const router = express.Router();
const appointmentController = require('../../controllers/parent/appointment.controller');

// CRUD
router.post('/', appointmentController.createAppointment);
router.get('/', appointmentController.getAppointments);
router.get('/:id', appointmentController.getAppointmentById);
router.put('/:id', appointmentController.updateAppointment);
router.delete('/:id', appointmentController.deleteAppointment);

// Approve / Decline
router.patch('/:id/respond', appointmentController.respondAppointment);

module.exports = router;
