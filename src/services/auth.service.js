// ============================================================================
// AUTH SERVICE
// ============================================================================

// services/auth.service.js
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const  User  = require('../models/User');
const emailService = require('./email.service');

class AuthService {
  async register(userData) {
    const { email, password, role, profile, tenantId } = userData;
    
    // Check if user exists
    console.log('Existing user check for registration b:');

    const existingUser = await User.findOne({ email });
    console.log('Existing user check for registration:', existingUser);
    if (existingUser) {
      throw new Error('Email already registered');
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);
    
    // Generate verification token
    const verificationToken = crypto.randomBytes(32).toString('hex');
    
    // Create user
    const user = await User.create({
      email,
      password: hashedPassword,
      role,
      profile,
      tenantId,
      verificationToken,
      status: role === 'admin' ? 'pending' : 'active'
    });
    
    // Send verification email
    // await emailService.sendVerificationEmail(email, verificationToken);
    
    // Generate tokens
    const accessToken = this.generateAccessToken(user._id, role);
    const refreshToken = this.generateRefreshToken(user._id);
    
    // Save refresh token
    user.refreshToken = refreshToken;
    await user.save();
    
    return {
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        profile: user.profile
      },
      accessToken,
      refreshToken
    };
  }
  
  async login(email, password) {
    // Find user with password
    const user = await User.findOne({ email }).select('+password');
    console.log('>>>>>>>>>>>>>>>> user',user)
    
    if (!user) {
      throw new Error('Invalid credentials');
    }
    
    // Check if user is active
    if (!user.isActive) {
      throw new Error('Account is deactivated');
    }
    
    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    console.log('>>>>>>>>>>>>>>>> isPasswordValid',isPasswordValid)

    if (!isPasswordValid) {
      throw new Error('Invalid credentials');
    }
    
    // Generate tokens
    const accessToken = this.generateAccessToken(user._id, user.role);
    const refreshToken = this.generateRefreshToken(user._id);
    
    // Update user
    user.refreshToken = refreshToken;
    user.lastLogin = new Date();
    await user.save();
    
    return {
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        profile: user.profile,
        tenantId: user.tenantId
      },
      accessToken,
      refreshToken
    };
  }
  
  async logout(userId) {
    await User.findByIdAndUpdate(userId, {
      refreshToken: null
    });
  }
  
  async refreshToken(refreshToken) {
    try {
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
      
      const user = await User.findById(decoded.userId);
      if (!user || user.refreshToken !== refreshToken) {
        throw new Error('Invalid refresh token');
      }
      
      const newAccessToken = this.generateAccessToken(user._id, user.role);
      const newRefreshToken = this.generateRefreshToken(user._id);
      
      user.refreshToken = newRefreshToken;
      await user.save();
      
      return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken
      };
    } catch (error) {
      throw new Error('Invalid refresh token');
    }
  }
  
  async forgotPassword(email) {
    const user = await User.findOne({ email });
    if (!user) {
      // Don't reveal if email exists
      return;
    }
    
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = Date.now() + 3600000; // 1 hour
    
    user.passwordResetToken = resetToken;
    user.passwordResetExpires = resetTokenExpiry;
    await user.save();
    
    await emailService.sendPasswordResetEmail(email, resetToken);
  }
  
  async resetPassword(token, newPassword) {
    const user = await User.findOne({
      passwordResetToken: token,
      passwordResetExpires: { $gt: Date.now() }
    });
    
    if (!user) {
      throw new Error('Invalid or expired reset token');
    }
    
    const hashedPassword = await bcrypt.hash(newPassword, 12);
    
    user.password = hashedPassword;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();
  }
  
  async verifyEmail(token) {
    const user = await User.findOne({ verificationToken: token });
    
    if (!user) {
      throw new Error('Invalid verification token');
    }
    
    user.isVerified = true;
    user.verificationToken = undefined;
    await user.save();
  }
  
  async updateProfile(userId, updates) {
    // const allowedUpdates = ['profile', 'preferences'];
    const filteredUpdates = {};
    
    // Object.keys(updates).forEach(key => {
    //   if (allowedUpdates.includes(key)) {
    //     filteredUpdates[key] = updates[key];
    //   }
    // });
    
    const user = await User.findByIdAndUpdate(
      userId,
      filteredUpdates,
      { new: true, runValidators: true }
    ).select('-password');
    
    return user;
  }
  
  generateAccessToken(userId, role) {
    return jwt.sign(
      { userId, role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
    );
  }
  
  generateRefreshToken(userId) {
    return jwt.sign(
      { userId },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );
  }
}

module.exports = new AuthService();
