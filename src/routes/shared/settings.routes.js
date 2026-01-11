const express = require('express');
const router = express.Router();
const settingsController = require('../../controllers/shared/settings.controller');

// Only admin or superadmin should access these
router.post('/', settingsController.createSettings);
router.get('/', settingsController.getSettings);
router.put('/', settingsController.updateSettings);
router.delete('/', settingsController.deleteSettings); // optional, usually not used

module.exports = router;
