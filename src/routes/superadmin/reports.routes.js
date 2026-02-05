// routes/admin/reports.routes.js
const express = require('express');
const router = express.Router();
const reportsController = require('../../controllers/superadmin/reports.controller');

router.get('/stats', reportsController.getReportStats);
// router.get('/attendance', reportsController.generateAttendancePDF);
// router.get('/payroll', reportsController.generatePayrollPDF);
// router.get('/staff-ratio', reportsController.generateStaffRatioPDF);
// router.get('/compliance', reportsController.generateCompliancePDF);
// router.get('/revenue', reportsController.generateRevenuePDF);
router.get('/attendance', reportsController.generateAttendanceReport);
router.get('/payroll', reportsController.generatePayrollReport);
router.get('/staff-ratio', reportsController.generateStaffRatioReport);
router.get('/compliance', reportsController.generateComplianceReport);
router.get('/revenue', reportsController.generateRevenueReport);

module.exports = router;