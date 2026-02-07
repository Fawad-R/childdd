const express = require('express');
const router = express.Router();
const childController = require('../../controllers/parent/child.controller');
const trackOnboarding = require('../../middlewares/onboardingTracker');

// List all children for the logged-in parent
router.get('/', childController.getMyChildren);

// Get a single child profile (only if belongs to parent)
router.get('/:id/profile', childController.getMyChildProfile);

// Add a new child (linked to this parent)
router.post('/',trackOnboarding ,childController.createMyChild);

// Update child profile (only if belongs to parent)
router.put('/:id', childController.updateMyChild);

router.delete('/:id', childController.deleteChild);


module.exports = router;
