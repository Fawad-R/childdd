const { ROLE_PERMISSIONS } = require('../config/roles');
const ApiError = require('../utils/ApiError');

const authorize = (...requiredPermissions) => {
  return (req, res, next) => {
    const userRole = req.userRole;
    const userPermissions = ROLE_PERMISSIONS[userRole] || [];

    const hasPermission = requiredPermissions.every(permission =>
      userPermissions.includes(permission)
    );

    if (!hasPermission) {
      return next(new ApiError(403, 'Insufficient permissions'));
    }

    next();
  };
};

const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.userRole)) {
      return next(new ApiError(403, 'Access denied for your role'));
    }
    next();
  };
};

module.exports = { authorize, authorizeRoles };