// middleware/auditLogger.js
const AuditLog = require('../models/AuditLog');

/**
 * Smart audit middleware - automatically logs based on HTTP method and route
 */
const auditLogger = async (req, res, next) => {
  console.log('audit called', req.user)  
  console.log('audit called', req.method)  
  console.log('audit called', req.auditRead)  
  console.log('audit called res', req.path,req.route)  
  // Skip audit for GET requests (read operations) unless specified
  if (req.method === 'GET' && !req.auditRead) {
    return next();
  }

  // Skip audit for non-authenticated requests
  if (!req.user) {
    return next();
  }

  // Capture the original response methods
  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);

  // Variables to store response data
  let responseData = null;

  // Override res.json
  res.json = function (data) {
    responseData = data;
    return originalJson(data);
  };

  // Override res.send
  res.send = function (data) {
    responseData = data;
    return originalSend(data);
  };

  // After response is sent
  res.on('finish', async () => {
    try {
      // Only log successful operations (2xx status codes)
      if (res.statusCode < 200 || res.statusCode >= 300) {
        return;
      }

      // Extract entity and action from route
      const { entity, action, entityId } = extractAuditInfo(req);
  console.log('entity, action, entityId called', entity, action, entityId)  

      // Skip if not a tracked entity
      if (!entity) return;

      // Create audit log
      await AuditLog.create({
        tenantId: req.user.tenantId,
        user: req.user._id,
        action: action,
        entity: entity,
        entityId: entityId,
        changes: {
          before: req.body?._original, // We'll capture this later
          after: req.body
        },
        ipAddress: req.ip || req.connection.remoteAddress,
        userAgent: req.headers['user-agent'],
        description: generateDescription(req, action, entity),
        severity: determineSeverity(action, entity, req.user.role)
      });

    } catch (err) {
      // Don't block the response if audit logging fails
      console.error('Audit log error:', err);
    }
  });

  next();
};

/**
 * Extract entity and action from request
 */
function extractAuditInfo(req) {
  const method = req.method;
  const path = req.route?.path || req.path;
  
  // Map HTTP methods to actions
  const actionMap = {
    'POST': 'create',
    'PUT': 'update',
    'PATCH': 'update',
    'DELETE': 'delete',
    'GET': 'read'
  };

  const action = actionMap[method] || 'unknown';

  // Extract entity from route path (e.g., /api/children/:id -> Child)
  // Define your entities here
  const entityPatterns = {
    '/children': 'Child',
    '/users': 'User',
    '/parents': 'Parent',
    '/staff': 'Staff',
    '/attendance': 'Attendance',
    '/payments': 'Payment',
    '/invoices': 'Invoice',
    '/tenants': 'Tenant',
    '/classrooms': 'Classroom',
    '/activities': 'Activity',
    '/incidents': 'Incident',
    '/medical-records': 'MedicalRecord'
  };

  let entity = null;
  for (const [pattern, entityName] of Object.entries(entityPatterns)) {
    if (path.includes(pattern)) {
      entity = entityName;
      break;
    }
  }

  // Extract entity ID from params or response
  const entityId = req.params?.id || null;

  return { entity, action, entityId };
}

/**
 * Generate human-readable description
 */
function generateDescription(req, action, entity) {
  const userName = req.user?.name || 'User';
  const actionMap = {
    'create': 'created',
    'update': 'updated',
    'delete': 'deleted',
    'read': 'viewed'
  };

  return `${userName} ${actionMap[action] || action} ${entity}`;
}

/**
 * Determine severity based on action and entity
 */
function determineSeverity(action, entity, userRole) {
  // Critical entities
  const criticalEntities = ['Child', 'MedicalRecord', 'Payment', 'User'];
  
  // Critical actions
  const criticalActions = ['delete'];
  
  // High severity: Super admin accessing tenant data
  if (userRole === 'superadmin') {
    return 'high';
  }

  // Critical: Delete critical entities
  if (criticalActions.includes(action) && criticalEntities.includes(entity)) {
    return 'critical';
  }

  // High: Delete any entity
  if (action === 'delete') {
    return 'high';
  }

  // Medium: Update critical entities
  if (action === 'update' && criticalEntities.includes(entity)) {
    return 'medium';
  }

  // Low: Everything else
  return 'low';
}

/**
 * Special audit for specific actions (use this for login, export, etc.)
 */
const auditAction = (action, entity, severity = 'low') => {
  return async (req, res, next) => {
    const originalJson = res.json.bind(res);

    res.json = function (data) {
      // Create audit log asynchronously
      if (res.statusCode >= 200 && res.statusCode < 300) {
        AuditLog.create({
          tenantId: req.user?.tenantId,
          user: req.user?._id,
          action: action,
          entity: entity,
          entityId: data?.data?._id || req.params?.id,
          ipAddress: req.ip || req.connection.remoteAddress,
          userAgent: req.headers['user-agent'],
          description: `${req.user?.name || 'User'} performed ${action} on ${entity}`,
          severity: severity
        }).catch(err => console.error('Audit log error:', err));
      }

      return originalJson(data);
    };

    next();
  };
};

/**
 * Mark a GET route as requiring audit
 */
const auditRead = (req, res, next) => {
  req.auditRead = true;
  next();
};

module.exports = {
  auditLogger,
  auditAction,
  auditRead
};