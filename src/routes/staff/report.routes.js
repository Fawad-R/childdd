const express = require("express");
const router = express.Router();
const reportController = require("../../controllers/staff/report.controller");

// CRUD
router.post("/", reportController.createReport);
router.get("/", reportController.getReports);
router.get("/:id", reportController.getReportById);
router.delete("/:id", reportController.deleteReport);
router.get("/by-child/:id", reportController.getReportsByChild);

// Status + download
router.patch("/:id/status", reportController.updateStatus);
router.get("/:id/download", reportController.downloadReport);

// Filters / Querying (optional)
router.get("/type/:type", reportController.getReportsByType);

module.exports = router;
