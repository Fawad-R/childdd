// ============================================================================
// AUTH SERVICE (Updated with Remember Me)
// ============================================================================

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const emailService = require('./email.service');
const Tenant = require("../models/Tenant");

class AuthService {

  async register(userData) {
    const { email, password, role, profile } = userData;

    // 1. Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new Error("Email already registered");
    }

    // 2. Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // 3. Generate verification token
    const verificationToken = crypto.randomBytes(32).toString("hex");

    let tenant = null;

    // 4. AUTO-CREATE TENANT FOR ADMIN
    if (role === "admin") {
      tenant = await Tenant.create({
        name: `${profile?.firstName || "New"} Daycare`,
        subdomain: email.split("@")[0] + "-" + Date.now(),
        contact: {
          email,
          phone: profile?.phone || "0000000000",
        },
        capacity: {
          expectedStaff: 0,
          expectedChildren: 0,
          expectedAdmins: 1,
        },
        status: "inactive",
        approvalStatus: "pending",
      });
    }

    // 5. Create user
    const user = await User.create({
      email,
      password: hashedPassword,
      role,
      profile,
      tenantId: tenant?._id || null,
      verificationToken,
      status: role === "admin" ? "pending" : "active",
    });

    // 6. Link tenant owner
    if (tenant) {
      tenant.owner = user._id;
      tenant.currentCounts.admins = 1;
      await tenant.save();
    }

    // 7. Tokens (default to no remember me on registration)
    const accessToken = this.generateAccessToken(user._id, role, false);
    const refreshToken = this.generateRefreshToken(user._id, false);

    user.refreshToken = refreshToken;
    await user.save();

    return {
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
        profile: user.profile,
      },
      accessToken,
      refreshToken,
    };
  }

  
  async login(email, password, rememberMe = false) {
    // Find user with password
    const user = await User.findOne({ email }).select('+password');
    console.log('>>>>>>>>>>>>>>>> user', user);
    
    if (!user) {
      // throw new Error('Invalid credentials');
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 });
      // return null;
    }
    
    // Check if user is active
    // if (!user.isActive) {
    if (user.status === 'inactive') {
      // throw new Error('Account is deactivated');
      throw Object.assign(new Error('Account is deactivated'), { statusCode: 403 });
      // return { error: "Account is not approved" };
    }
    
    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    console.log('>>>>>>>>>>>>>>>> isPasswordValid', isPasswordValid);

    if (!isPasswordValid) {
      // throw new Error('Invalid credentials');
      throw Object.assign(new Error('Invalid credentials'), { statusCode: 401 });

      //  return null;
    }
    
    // Generate tokens with appropriate expiration based on rememberMe
    const accessToken = this.generateAccessToken(user._id, user.role, rememberMe);
    const refreshToken = this.generateRefreshToken(user._id, rememberMe);
    
    // Update user
    user.refreshToken = refreshToken;
    user.lastLogin = new Date();
    console.log('>>>>>>>>>>>>>>>> before save user', user);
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
      refreshToken,
      rememberMe // Return this so frontend knows the session duration
    };
  }
  
  async logout(userId, res) {
    try {
      if (!userId) throw new Error("User ID is required for logout");

      // Clear refresh token in DB
      const user = await User.findByIdAndUpdate(userId, { refreshToken: null });
      console.log("User after logout:", user);

      return user;
    } catch (err) {
      console.error("Logout error:", err);
      throw err;
    }
  }

  async refreshToken(refreshToken) {
    try {
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
      
      const user = await User.findById(decoded.userId);
      if (!user || user.refreshToken !== refreshToken) {
        throw new Error('Invalid refresh token');
      }
      
      // Check if the original token had rememberMe
      const rememberMe = decoded.rememberMe || false;
      
      const newAccessToken = this.generateAccessToken(user._id, user.role, rememberMe);
      const newRefreshToken = this.generateRefreshToken(user._id, rememberMe);
      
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

  // If user doesn't exist → exit silently
  if (!user) {
    return true;
  }

  const resetToken = crypto.randomBytes(32).toString("hex");

  const resetTokenExpiry = Date.now() + 60 * 60 * 1000; // 1 hour

  user.passwordResetToken = resetToken;
  user.passwordResetExpires = resetTokenExpiry;

  await user.save();

  await emailService.sendPasswordResetEmail(email, resetToken);

  return true;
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
    const filteredUpdates = {};
    
    const user = await User.findByIdAndUpdate(
      userId,
      filteredUpdates,
      { new: true, runValidators: true }
    ).select('-password');
    
    return user;
  }
  
  /**
   * Generate access token with variable expiration
   * @param {string} userId - User ID
   * @param {string} role - User role
   * @param {boolean} rememberMe - Whether user selected "Remember Me"
   * @returns {string} JWT token
   */
  generateAccessToken(userId, role, rememberMe = false) {
    // If rememberMe: 7 days, else: 15 minutes
    const expiresIn = rememberMe ? '7d' : (process.env.JWT_EXPIRES_IN || '15m');
    // const expiresIn = '1m';
    
    return jwt.sign(
      { userId, role, rememberMe },
      process.env.JWT_SECRET,
      { expiresIn }
    );
  }
  
  /**
   * Generate refresh token with variable expiration
   * @param {string} userId - User ID
   * @param {boolean} rememberMe - Whether user selected "Remember Me"
   * @returns {string} JWT token
   */
  generateRefreshToken(userId, rememberMe = false) {
    // If rememberMe: 30 days, else: 7 days
    const expiresIn = rememberMe ? '30d' : '7d';
    // const expiresIn = '1m';
    
    return jwt.sign(
      { userId, rememberMe },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn }
    );
  }
}

module.exports = new AuthService();