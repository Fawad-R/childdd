const ApiError = require('../utils/ApiError');

const validateTenant = async (req, res, next) => {
  try {
    // SuperAdmin can access all tenants
    if (req.userRole === 'superadmin') {
      return next();
    }

    // Check if user belongs to the tenant
    const tenantId = req.params.tenantId || req.body.tenantId || req.tenantId;

    if (!tenantId) {
      throw new ApiError(400, 'Tenant ID required');
    }

    if (req.tenantId.toString() !== tenantId.toString()) {
      throw new ApiError(403, 'Access denied to this tenant');
    }

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { validateTenant };