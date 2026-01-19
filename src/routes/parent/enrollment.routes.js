// routes/parent/enrollment.routes.js
const express = require('express');
const router = express.Router();
const enrollmentController = require('../../controllers/parent/enrollment.controller');
// const { protect, restrictTo } = require('../../middleware/auth');

// All routes require authentication and parent role
// router.use(protect);
// router.use(restrictTo('parent'));

// Get all enrollments for logged-in parent (with all their children)
router.get('/', enrollmentController.getParentEnrollments);

// Get specific enrollment by child ID
router.get('/child/:childId', enrollmentController.getEnrollmentByChild);

// Update specific enrollment section
router.patch('/child/:childId/section', enrollmentController.updateEnrollmentSection);

// Save signature
router.post('/child/:childId/signature', enrollmentController.saveSignature);

// Upload document
router.post('/child/:childId/document', enrollmentController.uploadDocument);

// Submit enrollment
router.post('/child/:childId/submit', enrollmentController.submitEnrollment);

router.post(
  '/child/:childId/accept-terms',
  enrollmentController.acceptTerms
);

// Save signature (already exists, but ensure it's there)
router.post(
  '/:childId/enrollment/signature',
  enrollmentController.saveSignature
);

module.exports = router;


// ============================================
// In your main app.js or routes/index.js, add:
// ============================================
// const parentEnrollmentRoutes = require('./routes/parent/enrollment.routes');
// app.use('/api/parent/enrollments', parentEnrollmentRoutes);