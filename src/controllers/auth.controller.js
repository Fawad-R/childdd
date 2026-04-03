// ============================================================================
// AUTH CONTROLLER (Updated with Remember Me)
// ============================================================================

const authService = require("../services/auth.service");
const User = require("../models/User");

// Helper for unified error responses
const sendError = (res, status, message) => {
  return res.status(status).json({
    success: false,
    message,
  });
};

exports.register = async (req, res, next) => {
  try {
    const { email, password, role, profile, tenantId } = req.body;

    if (!email || !password || !role) {
      return sendError(res, 400, "Email, password, and role are required");
    }

    const result = await authService.register({
      email,
      password,
      role,
      profile,
      tenantId,
    });
    const { accessToken, refreshToken, user } = result;
    console.log("Registration Result:", result);
    
    // ✅ Store refresh token in HttpOnly cookie
    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: {
        user,
        accessToken,
      },
    });
  } catch (error) {
    return next(error);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password, rememberMe } = req.body;
    console.log("Login request:", { email, rememberMe });
    
    if (!email || !password) {
      return sendError(res, 400, "Email and password are required");
    }

    // Pass rememberMe to the service
    const result = await authService.login(email, password, rememberMe);

    if (!result) {
      // return sendError(res, 401, "Invalid email or password");
      return sendError(res, 401, "Authentication failed");
    }

    const { accessToken, refreshToken, user } = result;
    console.log("Login Result:", result);

    // ✅ Store refresh token in HttpOnly cookie with dynamic maxAge
    const cookieMaxAge = rememberMe 
      ? 30 * 24 * 60 * 60 * 1000  // 30 days if rememberMe
      : 7 * 24 * 60 * 60 * 1000;   // 7 days if not

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: cookieMaxAge,
    });

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user,
        accessToken,
        rememberMe, // Send back to frontend for info
      },
    });
  } catch (error) {
    if (error.message && error.message.includes("Invalid credentials")) {
      // return sendError(res, 401, "Invalid email or password");
      return sendError(res, error.statusCode || 400, error.message || "Something went wrong");
    }
    return next(error);
  }
};

exports.logout = async (req, res, next) => {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({ 
        success: false, 
        message: "Unauthorized: User not found" 
      });
    }

    await authService.logout(req.user._id);

    // Clear both possible cookie names
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    });
    
    res.clearCookie("jwt", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    });

    return res.json({
      success: true,
      message: "Logout successful",
    });
  } catch (error) {
    console.error("Controller logout error:", error);
    return res.status(500).json({ 
      success: false, 
      message: "Server error during logout" 
    });
  }
};

exports.refreshToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return sendError(res, 400, "Refresh token is required");
    }

    const result = await authService.refreshToken(refreshToken);

    if (!result) {
      return sendError(res, 401, "Invalid or expired refresh token");
    }

    return res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return sendError(res, 400, "Email is required");
    }

    await authService.forgotPassword(email);

    // Always return same response
    return res.json({
      success: true,
      message: "If the email exists, a password reset link has been sent",
    });

  } catch (error) {
    return next(error);
  }
};
exports.resetPassword = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    if (!password) {
      return sendError(res, 400, "Password is required");
    }

    await authService.resetPassword(token, password);

    return res.json({
      success: true,
      message: "Password reset successful",
    });
  } catch (error) {
    return next(error);
  }
};

exports.verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.params;

    await authService.verifyEmail(token);

    return res.json({
      success: true,
      message: "Email verified successfully",
    });
  } catch (error) {
    return next(error);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id)
      .populate("tenantId")
      .select("-password");

    if (!user) {
      return sendError(res, 404, "User not found");
    }

    return res.json({
      success: true,
      data: user,
    });
  } catch (error) {
    return next(error);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const updates = req.body;
    console.log('updates', updates);
    const user = await authService.updateProfile(req.user._id, updates);

    if (!user) {
      return sendError(res, 404, "User not found");
    }

    return res.json({
      success: true,
      message: "Profile updated successfully",
      data: user,
    });
  } catch (error) {
    return next(error);
  }
};