// ============================================================================
// MAIN ROUTES FILE
// ============================================================================

// routes/index.js
const express = require('express');
const router = express.Router();

// Import route modules
const authRoutes = require('./auth.routes');
const superadminRoutes = require('./superadmin');
const adminRoutes = require('./admin');
const staffRoutes = require('./staff');
const parentRoutes = require('./parent');

// Public routes
router.use('/auth', authRoutes);

// Protected routes
router.use('/superadmin', superadminRoutes);
router.use('/admin', adminRoutes);
router.use('/staff', staffRoutes);
router.use('/parent', parentRoutes);

module.exports = router;
