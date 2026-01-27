const jwt = require('jsonwebtoken');
const  User  = require('../models/User');

exports.authenticate = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    // console.log('Authenticating token:', token);
    // console.log('Authenticating token:ss', req.headers.authorization);
    if (!token) {
      return res.status(401).json({ 
        success: false, 
        message: 'Authentication required' 
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // console.log('Authenticating token:decoded', decoded);

    const user = await User.findById(decoded.userId).select('-password');
    // console.log('Authenticating token:user', user);
    
    if (!user || !user.isActive) {
      return res.status(401).json({ 
        success: false, 
        message: 'User not found or inactive' 
      });
    }

    req.user = user;
    next();
  } catch (error) {console.error('Authentication error:', error);
    return res.status(401).json({ 
      success: false, 
      message: 'Invalid or expired token' 
    });
  }
};