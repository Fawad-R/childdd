
// middlewares/tenantIsolation.js
exports.tenantIsolation = (req, res, next) => {
  // SuperAdmin can access all tenants
  if (req.user.role === 'superadmin') {
    return next();
  }
  
  // For other roles, ensure tenantId matches
  req.tenantId = req.user.tenantId;
  next();
};