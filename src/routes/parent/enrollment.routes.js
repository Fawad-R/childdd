const express = require("express");
const router = express.Router();
const enrollmentController = require("../../controllers/parent/enrollment.controller");
// const auth = require("../middleware/auth");

// Parent/Staff ROLES later
router.post("/",  enrollmentController.createEnrollment);
router.get("/", enrollmentController.getAllEnrollments);
router.get("/:id", enrollmentController.getEnrollmentById);
router.put("/:id", enrollmentController.updateEnrollment);
router.delete("/:id", enrollmentController.deleteEnrollment);

// Admin review status change (will implement later)
router.patch("/:id/status",  enrollmentController.updateEnrollmentStatus);

module.exports = router;
