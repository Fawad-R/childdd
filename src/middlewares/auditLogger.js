// middleware/auditLogger.js
const AuditLog = require('../models/AuditLog');

/**
 * Smart audit middleware - automatically logs based on HTTP method and route
 */
const auditLogger = async (req, res, next) => {
  console.log('=== AUDIT LOGGER START ===');
  console.log('Method:', req.method);
  console.log('Path:', req.path);
  console.log('Base URL:', req.baseUrl);
  console.log('Original URL:', req.originalUrl);
  console.log('Full Path:', req.baseUrl + req.path);
  console.log('User:', req.user?._id);
  
  // Skip audit for GET requests (read operations) unless specified
  if (req.method === 'GET' && !req.auditRead) {
    console.log('Skipping: GET request without auditRead flag');
    return next();
  }

  // Skip audit for non-authenticated requests
  if (!req.user) {
    console.log('Skipping: No authenticated user');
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
        console.log('Skipping: Non-success status code', res.statusCode);
        return;
      }

      // Extract entity and action from route
      const { entity, action, entityId } = extractAuditInfo(req, responseData);
      
      console.log('Extracted Info:', { entity, action, entityId });

      // Skip if not a tracked entity
      if (!entity) {
        console.log('Skipping: Entity not tracked');
        return;
      }

      // Create audit log
      const auditLog = await AuditLog.create({
        tenantId: req.user.tenantId,
        user: req.user._id,
        action: action,
        entity: entity,
        entityId: entityId,
        changes: {
          before: req.body?._original,
          after: req.body
        },
        ipAddress: req.ip || req.connection.remoteAddress,
        userAgent: req.headers['user-agent'],
        description: generateDescription(req, action, entity),
        severity: determineSeverity(action, entity, req.user.role)
      });

      console.log('✅ Audit log created:', auditLog._id);

    } catch (err) {
      console.error('❌ Audit log error:', err);
    }
  });

  next();
};

/**
 * Extract entity and action from request
 */
function extractAuditInfo(req, responseData) {
  const method = req.method;
  
  // Use originalUrl or combine baseUrl + path to get full path
  const fullPath = req.originalUrl || (req.baseUrl + req.path);
  
  console.log('Extracting from full path:', fullPath);
  
  // Map HTTP methods to actions
  const actionMap = {
    'POST': 'create',
    'PUT': 'update',
    'PATCH': 'update',
    'DELETE': 'delete',
    'GET': 'read'
  };

  const action = actionMap[method] || 'unknown';

  // Extract entity from route path - check if path CONTAINS the pattern
  const entityPatterns = {
    '/children': 'Child',
    '/user': 'User',
    '/parent': 'Parent',
    '/staff': 'Staff',
    '/attendance': 'Attendance',
    '/payment': 'Payment',
    '/invoice': 'Invoice',
    '/tenant': 'Tenant',
    '/classroom': 'Classroom',
    '/activit': 'Activity', // matches both activity and activities
    '/incident': 'Incident',
    '/medical': 'MedicalRecord',
    '/time-tracking': 'TimeTracking',
    '/enrollment': 'Enrollment',
    '/plan': 'Plan',
    '/feature': 'Feature',
    '/billing': 'Billing',
    '/report': 'Report',
    '/analytics': 'Analytics',
    '/compliance': 'Compliance'
  };

  let entity = null;
  
  // Check each pattern (order matters - more specific first)
  for (const [pattern, entityName] of Object.entries(entityPatterns)) {
    if (fullPath.toLowerCase().includes(pattern.toLowerCase())) {
      entity = entityName;
      console.log(`✓ Matched pattern '${pattern}' -> Entity: ${entityName}`);
      break;
    }
  }

  // Extract entity ID from params or response
  let entityId = req.params?.id || 
                 req.params?.childId || 
                 req.params?.userId || 
                 req.params?.tenantId ||
                 req.params?.staffId;
  
  // If no ID in params, try to get from response body
  if (!entityId && responseData) {
    if (typeof responseData === 'string') {
      try {
        responseData = JSON.parse(responseData);
      } catch (e) {
        // Not JSON, skip
      }
    }
    
    // Try different response structures
    if (responseData?.data?._id) {
      entityId = responseData.data._id;
    } else if (responseData?.data?.id) {
      entityId = responseData.data.id;
    } else if (responseData?._id) {
      entityId = responseData._id;
    } else if (responseData?.id) {
      entityId = responseData.id;
    }
  }

  return { entity, action, entityId };
}

/**
 * Generate human-readable description
 */
function generateDescription(req, action, entity) {
  const userName = `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'User';
  const actionMap = {
    'create': 'created',
    'update': 'updated',
    'delete': 'deleted',
    'read': 'viewed'
  };

  const actionText = actionMap[action] || action;
  
  // Add more context based on entity
  let description = `${userName} ${actionText} ${entity}`;
  
  // Add specific details if available
  if (req.body?.name) {
    description += ` (${req.body.name})`;
  } else if (req.body?.email) {
    description += ` (${req.body.email})`;
  } else if (req.body?.firstName && req.body?.lastName) {
    description += ` (${req.body.firstName} ${req.body.lastName})`;
  }

  return description;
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
      if (res.statusCode >= 200 && res.statusCode < 300 && req.user) {
        const userName = `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'User';
        
        AuditLog.create({
          tenantId: req.user?.tenantId,
          user: req.user?._id,
          action: action,
          entity: entity,
          entityId: data?.data?._id || data?._id || req.params?.id,
          ipAddress: req.ip || req.connection.remoteAddress,
          userAgent: req.headers['user-agent'],
          description: `${userName} performed ${action} on ${entity}`,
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