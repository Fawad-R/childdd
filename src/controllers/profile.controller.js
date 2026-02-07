/**
 * Change password for currently authenticated user
 * POST /api/auth/change-password
 */
const authService = require('../services/auth.service');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    console.log(req.user,'req.user')
    const userId = req.user._id;

    // Validate input
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ 
        success: false,
        message: 'Current password and new password are required' 
      });
    }

    // Validate new password strength
    if (newPassword.length < 8) {
      return res.status(400).json({ 
        success: false,
        message: 'New password must be at least 8 characters long' 
      });
    }

    // Check password complexity
    const hasUpperCase = /[A-Z]/.test(newPassword);
    const hasLowerCase = /[a-z]/.test(newPassword);
    const hasNumber = /\d/.test(newPassword);

    if (!hasUpperCase || !hasLowerCase || !hasNumber) {
      return res.status(400).json({ 
        success: false,
        message: 'Password must contain at least one uppercase letter, one lowercase letter, and one number' 
      });
    }

    // Get user with password field
    const user = await User.findById(userId).select('+password');
    
    if (!user) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }

    // Verify current password
    const isPasswordValid = await bcrypt.compare(currentPassword, user.password);
    
    if (!isPasswordValid) {
      return res.status(401).json({ 
        success: false,
        message: 'Current password is incorrect' 
      });
    }

    // Check if new password is same as current
    const isSamePassword = await bcrypt.compare(newPassword, user.password);
    
    if (isSamePassword) {
      return res.status(400).json({ 
        success: false,
        message: 'New password must be different from current password' 
      });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update password
    user.password = hashedPassword;
    user.passwordChangedAt = new Date();
    await user.save();

    res.json({ 
      success: true, 
      message: 'Password changed successfully' 
    });
  } catch (error) {
    console.error('Error changing password:', error);
    next(error);
  }
};

/**
 * Admin endpoint to update user password
 * PATCH /api/admin/user/:id/password
 */
exports.updateUserPassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const targetUserId = req.params.id;

    // Validate input
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ 
        success: false,
        message: 'Current password and new password are required' 
      });
    }

    // Build query with tenant filtering
    const query = { _id: targetUserId };
    
    if (req.user.role !== 'superadmin') {
      query.tenantId = req.tenantId;
    }

    // Get user with password field
    const user = await User.findOne(query).select('+password');
    
    if (!user) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }

    // Verify current password
    const isPasswordValid = await bcrypt.compare(currentPassword, user.password);
    
    if (!isPasswordValid) {
      return res.status(401).json({ 
        success: false,
        message: 'Current password is incorrect' 
      });
    }

    // Validate new password
    if (newPassword.length < 8) {
      return res.status(400).json({ 
        success: false,
        message: 'New password must be at least 8 characters long' 
      });
    }

    // Hash and update password
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    user.passwordChangedAt = new Date();
    await user.save();

    res.json({ 
      success: true, 
      message: 'Password updated successfully',
      data: {
        _id: user._id,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Error updating user password:', error);
    next(error);
  }
};

// controllers/user/profile.controller.js

// const User = require('../../models/User');
// const bcrypt = require('bcryptjs');

/**
 * Get current user's profile
 * GET /api/user/profile
 */
exports.getMyProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('-password');

    if (!user) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }

    res.json({ 
      success: true, 
      data: user 
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    next(error);
  }
};

/**
 * Update current user's profile
 * PUT /api/user/profile
 * Users can only update their own profile data (not email or role)
 */
exports.updateMyProfile = async (req, res, next) => {
  try {
    const { profile } = req.body;
    console.log(req.body)
    if (!profile) {
      return res.status(400).json({ 
        success: false,
        message: 'Profile data is required' 
      });
    }

    // Validate profile data
    if (profile.firstName && profile.firstName.trim().length === 0) {
      return res.status(400).json({ 
        success: false,
        message: 'First name cannot be empty' 
      });
    }

    if (profile.lastName && profile.lastName.trim().length === 0) {
      return res.status(400).json({ 
        success: false,
        message: 'Last name cannot be empty' 
      });
    }

    // Phone number validation (if provided)
    if (profile.phoneNumber) {
      const phoneRegex = /^[\d\s\-\+\(\)]+$/;
      if (!phoneRegex.test(profile.phoneNumber)) {
        return res.status(400).json({ 
          success: false,
          message: 'Invalid phone number format' 
        });
      }
    }

    // Emergency contact validation (if provided)
    if (profile.emergencyContact) {
      const phoneRegex = /^[\d\s\-\+\(\)]+$/;
      if (!phoneRegex.test(profile.emergencyContact)) {
        return res.status(400).json({ 
          success: false,
          message: 'Invalid emergency contact format' 
        });
      }
    }

    // Only allow updating specific profile fields
    const allowedFields = [
      'firstName',
      'lastName',
      'phoneNumber',
      'designation',
      'emergencyContact',
      'address',
      'city',
      'state',
      'zipCode',
      'country',
      'bio',
      'dateOfBirth'
    ];

    const updateData = {};
    allowedFields.forEach(field => {
      if (profile[field] !== undefined) {
        updateData[`profile.${field}`] = profile[field];
      }
    });

    // Update user profile
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updateData },
      { 
        new: true, 
        runValidators: true 
      }
    ).select('-password');

    if (!updatedUser) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }

    res.json({ 
      success: true, 
      message: 'Profile updated successfully',
      data: updatedUser 
    });
  } catch (error) {
    console.error('Error updating profile:', error);
    
    if (error.name === 'ValidationError') {
      return res.status(400).json({ 
        success: false,
        message: 'Validation error',
        errors: Object.values(error.errors).map(e => e.message)
      });
    }
    
    next(error);
  }
};

/**
 * Update user avatar
 * POST /api/user/profile/avatar
 */
exports.updateAvatar = async (req, res, next) => {
  try {
    // Check if file was uploaded
    if (!req.file) {
      return res.status(400).json({ 
        success: false,
        message: 'No file uploaded' 
      });
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
    if (!allowedTypes.includes(req.file.mimetype)) {
      return res.status(400).json({ 
        success: false,
        message: 'Invalid file type. Only JPEG, PNG, and WebP images are allowed' 
      });
    }

    // Validate file size (max 5MB)
    if (req.file.size > 5 * 1024 * 1024) {
      return res.status(400).json({ 
        success: false,
        message: 'File size too large. Maximum size is 5MB' 
      });
    }

    // TODO: Upload to cloud storage (AWS S3, Cloudinary, etc.)
    // For now, we'll store the file path
    const avatarUrl = `/uploads/avatars/${req.file.filename}`;

    // Update user's avatar
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { 
        $set: { 'profile.avatarUrl': avatarUrl }
      },
      { new: true }
    ).select('-password');

    if (!updatedUser) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }

    res.json({ 
      success: true, 
      message: 'Avatar updated successfully',
      data: {
        avatarUrl: updatedUser.profile.avatarUrl
      }
    });
  } catch (error) {
    console.error('Error updating avatar:', error);
    next(error);
  }
};

/**
 * Delete user avatar
 * DELETE /api/user/profile/avatar
 */
exports.deleteAvatar = async (req, res, next) => {
  try {
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { 
        $unset: { 'profile.avatarUrl': '' }
      },
      { new: true }
    ).select('-password');

    if (!updatedUser) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }

    res.json({ 
      success: true, 
      message: 'Avatar deleted successfully',
      data: updatedUser
    });
  } catch (error) {
    console.error('Error deleting avatar:', error);
    next(error);
  }
};

/**
 * Update notification preferences
 * PATCH /api/user/profile/preferences
 */
exports.updatePreferences = async (req, res, next) => {
  try {
    const { preferences } = req.body;

    if (!preferences) {
      return res.status(400).json({ 
        success: false,
        message: 'Preferences data is required' 
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { 
        $set: { 'preferences': preferences }
      },
      { 
        new: true,
        runValidators: true 
      }
    ).select('-password');

    if (!updatedUser) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }

    res.json({ 
      success: true, 
      message: 'Preferences updated successfully',
      data: updatedUser
    });
  } catch (error) {
    console.error('Error updating preferences:', error);
    next(error);
  }
};

/**
 * Deactivate own account
 * POST /api/user/profile/deactivate
 */
exports.deactivateAccount = async (req, res, next) => {
  try {
    const { password, reason } = req.body;

    if (!password) {
      return res.status(400).json({ 
        success: false,
        message: 'Password is required to deactivate account' 
      });
    }

    // Get user with password
    const user = await User.findById(req.user._id).select('+password');

    if (!user) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({ 
        success: false,
        message: 'Invalid password' 
      });
    }

    // Update user status
    user.status = 'inactive';
    user.deactivatedAt = new Date();
    user.deactivationReason = reason || 'User requested deactivation';
    await user.save();

    res.json({ 
      success: true, 
      message: 'Account deactivated successfully'
    });
  } catch (error) {
    console.error('Error deactivating account:', error);
    next(error);
  }
};