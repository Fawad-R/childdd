// ============================================================================
// AUTH CONTROLLER (With Improved Error Handling)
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
    console.log("Login Result:", result);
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
        accessToken, // 👈 frontend only needs this
      },
    });

    
    // return res.status(201).json({
    //   success: true,
    //   message: "Registration successful",
    //   data: result,
    // });

  } catch (error) {
    return next(error);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    console.log(">>>>>>>>>>>>>>>>", req.body);
    if (!email || !password) {
      return sendError(res, 400, "Email and password are required");
    }

    const result = await authService.login(email, password);

    // If login returns null or false-like, treat as invalid credentials
    if (!result) {
      return sendError(res, 401, "Invalid email or password");
    }

    const { accessToken, refreshToken, user } = result;
    console.log("Login Result:", result);

    // ✅ Store refresh token in HttpOnly cookie
    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user,
        accessToken, // 👈 frontend only needs this
      },
    });

    // return res.status(200).json({
    //   success: true,
    //   message: 'Login successful',
    //   data: result
    // });
  } catch (error) {
    if (error.message && error.message.includes("Invalid credentials")) {
      return sendError(res, 401, "Invalid email or password");
    }
    return next(error);
  }
};

// auth.controller.js
exports.logout = async (req, res, next) => {
  try {
    // Check if req.user exists
    if (!req.user || !req.user._id) {
      return res.status(401).json({ success: false, message: "Unauthorized: User not found" });
    }

    await authService.logout(req.user._id);

    // Clear cookie
    res.clearCookie("jwt", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "Strict",
    });

    return res.json({
      success: true,
      message: "Logout successful",
    });
  } catch (error) {
    console.error("Controller logout error:", error);
    return res.status(500).json({ success: false, message: "Server error during logout" });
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

    return res.json({
      success: true,
      message: "Password reset email sent",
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
