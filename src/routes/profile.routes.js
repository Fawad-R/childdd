const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profile.controller');
const { authenticate } = require('../middlewares/auth');

router.use(authenticate);

router.post('/change-password',  profileController.changePassword);
router.patch('/:id/password', 
//   authenticate, 
//   authorize(['admin', 'superadmin']), 
  profileController.updateUserPassword
);
// Profile routes
router.get('/profile', profileController.getMyProfile);
router.put('/profile', profileController.updateMyProfile);

// Avatar routes
// upload.single('avatar'),
router.post('/profile/avatar',  profileController.updateAvatar);
router.delete('/profile/avatar', profileController.deleteAvatar);

// Preferences
router.patch('/profile/preferences', profileController.updatePreferences);

// Password change
router.post('/change-password', profileController.changePassword);

// Account deactivation
router.post('/profile/deactivate', profileController.deactivateAccount);
module.exports = router;