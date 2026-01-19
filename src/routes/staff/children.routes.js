// routes/admin/children.routes.js
const express = require('express');
const router = express.Router();
const childrenController = require('../../controllers/staff/children.controller');

// List + Detail + CRUD
router.get('/by-classroom/:id', childrenController.getChildrenByClassroom);

router.get('/', childrenController.getAllChildren);
router.get('/list', childrenController.getChildrenList);
router.get('/stats/summary', childrenController.getChildrenStats);
router.get('/alerts/medical', childrenController.getMedicalAlerts);
router.get('/:id/profile', childrenController.getChildProfile);
router.get('/:id/documents', childrenController.getDocumentsByChild);

router.get('/:id', childrenController.getChildById);
// router.post('/', childrenController.createChild);
// router.put('/:id', childrenController.updateChild);
// router.delete('/:id', childrenController.deleteChild);

module.exports = router;
