const cloudinary = require('../config/cloudinary');
const User = require('../models/User');


exports.uploadToCloudinary = async (req, res) => {
  try {
    console.log('calling gile heere',req.file)
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded',
      });
    }

    const file = req.file;

    res.status(200).json({
      success: true,
      data: {
        url: file.path,          // Cloudinary secure URL
        name: file.originalname,
        size: file.size,
        mimeType: file.mimetype,
      },
    });
  } catch (error) {
    console.log('calling gile heere error',error)

    res.status(500).json({
      success: false,
      message: 'File upload failed',
    });
  }
};

exports.uploadToCloudinaryUserImage = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    // Upload to Cloudinary
    const result = await cloudinary.uploader.upload(req.file.path, {
      folder: 'user_uploads', // optional: organize files
      resource_type: 'auto',
    });

    // Save URL to user profile
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { 'profile.uploadedFile': result.secure_url } },
      { new: true }
    ).select('-password');

    res.json({
      success: true,
      message: 'File uploaded successfully',
      data: {
        url: result.secure_url,
        user: updatedUser
      }
    });
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    next(error);
  }
};
