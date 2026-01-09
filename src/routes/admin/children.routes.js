
// routes/admin/children.routes.js
const express = require('express');
const router = express.Router();
const childrenController = require('../../controllers/admin/children.controller');

router.get('/', childrenController.getAllChildren);
router.get('/:id', childrenController.getChildById);
router.post('/', childrenController.createChild);
router.put('/:id', childrenController.updateChild);
router.delete('/:id', childrenController.deleteChild);
// router.patch('/:id/enrollment', childrenController.updateEnrollmentStatus);
// router.get('/:id/activities', childrenController.getChildActivities);
// router.get('/:id/incidents', childrenController.getChildIncidents);
// router.post('/:id/documents', childrenController.uploadDocument);

module.exports = router;
