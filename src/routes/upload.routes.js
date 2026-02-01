const express = require('express');
const router = express.Router();
const upload = require('../middlewares/cloudinaryUpload');
const { uploadToCloudinary,uploadToCloudinaryUserImage } = require('../controllers/upload.controller');
const auth = require('../middlewares/auth'); // your existing auth
const {authenticate} = require('../middlewares/auth');

router.post(
  '/',
  upload.single('file'),
  (err, req, res, next) => {
    console.error('MULTER ERROR:', err);

    return res.status(400).json({
      success: false,
      message: err.message || 'Upload failed',
    });
  },
  uploadToCloudinary
);

router.post(
  '/user-image',
  authenticate,
  upload.single('file'),
  (err, req, res, next) => {
    console.error('MULTER ERROR:', err);

    return res.status(400).json({
      success: false,
      message: err.message || 'Upload failed',
    });
  },
  uploadToCloudinaryUserImage
);

module.exports = router;
