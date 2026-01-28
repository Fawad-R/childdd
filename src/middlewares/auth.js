const jwt = require('jsonwebtoken');
const User = require('../models/User');

exports.authenticate = async (req, res, next) => {
  try {
        const refreshToken = req.headers['x-refresh-token'] || req.cookies?.refreshToken;
      console.log('Refresh Token:', refreshToken);
    const accessToken = req.headers.authorization?.split(' ')[1];
    
    // if (!accessToken) {
    //   return res.status(401).json({ 
    //     success: false, 
    //     message: 'Authentication required' 
    //   });
    // }

    try {
      // Try to verify access token
      // JWT_ACCESS_SECRET
      const decoded = jwt.verify(accessToken, process.env.JWT_SECRET);
      
      const user = await User.findById(decoded.userId).select('-password');
      
      if (!user || !user.isActive) {
        return res.status(401).json({ 
          success: false, 
          message: 'User not found or inactive' 
        });
      }

      req.user = user;
      req.userRole = decoded.role; // ← Add role to request if needed
      next();
      
    } catch (accessError) {
      // Access token expired or invalid
      if (accessError.name === 'TokenExpiredError') {
        // Try to refresh using refresh token
        const refreshToken = req.headers['x-refresh-token'] || req.cookies?.refreshToken;
        
        if (!refreshToken) {
          return res.status(401).json({ 
            success: false, 
            message: 'Access token expired. Please login again.',
            requiresLogin: true
          });
        }

        try {
          // Verify refresh token
          const refreshDecoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
          
          const user = await User.findById(refreshDecoded.userId).select('-password');
          
          if (!user || !user.isActive) {
            return res.status(401).json({ 
              success: false, 
              message: 'User not found or inactive',
              requiresLogin: true
            });
          }

          // Verify refresh token is still valid in database
          if (user.refreshToken !== refreshToken) {
            return res.status(401).json({ 
              success: false, 
              message: 'Invalid refresh token. Please login again.',
              requiresLogin: true
            });
          }

          // Generate new access token with role
          const newAccessToken = jwt.sign(
            { userId: user._id, role: user.role }, // ← Include role
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
          );

          // Send new access token in response header
          res.setHeader('X-New-Access-Token', newAccessToken);
          
          req.user = user;
          req.userRole = user.role; // ← Add role to request
          req.tokenRefreshed = true;
          next();
          
        } catch (refreshError) {
          return res.status(401).json({ 
            success: false, 
            message: 'Refresh token expired. Please login again.',
            requiresLogin: true
          });
        }
      } else {
        // Invalid token format
        return res.status(401).json({ 
          success: false, 
          message: 'Invalid token' 
        });
      }
    }
    
  } catch (error) {
    console.error('Authentication error:', error);
    return res.status(500).json({ 
      success: false, 
      message: 'Authentication failed' 
    });
  }
};