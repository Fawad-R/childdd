const express = require('express');
const router = express.Router();
const eventController = require('../../controllers/admin/event.controller');

// CRUD
router.post('/', eventController.createEvent);
router.get('/', eventController.getEvents);
router.get('/:id', eventController.getEventById);
router.put('/:id', eventController.updateEvent);
router.patch('/:id/status', eventController.changeStatus);
router.patch('/:id/rsvp', eventController.handleRSVP);
router.delete('/:id', eventController.deleteEvent);

// Filters
router.get('/calendar/month', eventController.getEventsByMonth);
// router.get('/calendar/week', eventController.getEventsByWeek);
// router.get('/calendar/day', eventController.getEventsByDay);

module.exports = router;
