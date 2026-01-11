// routes/auditLog.routes.js
const express = require('express');
const router = express.Router();
const auditLogController = require('../../controllers/superadmin/audit.controller');

// POST
router.post('/', auditLogController.createAuditLog);

// GET LIST (filters + pagination)
router.get('/', auditLogController.getAuditLogs);

// GET SINGLE
router.get('/:id', auditLogController.getAuditLogById);

// DELETE
router.delete('/:id', auditLogController.deleteAuditLog);

module.exports = router;
