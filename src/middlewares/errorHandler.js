// // middlewares/errorHandler.js
// exports.errorHandler = (err, req, res, next) => {
//   console.error(err.stack);
  
//   res.status(err.statusCode || 500).json({
//     success: false,
//     message: err.message || 'Internal server error',
//     ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
//   });
// };

// middlewares/errorHandler.js
const ErrorLog = require('../models/ErrorLog');
const TenantNotificationService = require('../services/tenant.notification.service');
const ApiError = require('../utils/ApiError');

/**
 * Global error handler - catches all errors and logs them
 */
exports.errorHandler = async (err, req, res, next) => {
  // Default to 500 server error
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  // Log to console for development
  if (process.env.NODE_ENV === 'development') {
    console.error('Error:', err);
  }

  // Determine severity based on status code
  let severity = 'Low';
  if (statusCode >= 500) severity = 'Critical';
  else if (statusCode >= 400) severity = 'Medium';

  // Create error log in database (async, don't block response)
  createErrorLog(err, req, statusCode, severity).catch(logErr => {
    console.error('Failed to create error log:', logErr);
  });

  if (statusCode >= 500) {
    // 🔔 TRIGGER NOTIFICATION
    TenantNotificationService.notifyCriticalError(
      err.message,
      req.originalUrl
    ).catch(console.error);
  }
  // Send error response to client
  res.status(statusCode).json({
    success: false,
    message: message,
    ...(process.env.NODE_ENV === 'development' && { 
      stack: err.stack,
      error: err 
    })
  });
};

/**
 * Create error log entry
 */
async function createErrorLog(err, req, statusCode, severity) {
  try {
    // Only log server errors and critical client errors
    if (statusCode < 400) return;

    // Don't log authentication errors (too noisy)
    if (statusCode === 401 || statusCode === 403) return;

    await ErrorLog.create({
      tenantId: req.user?.tenantId || null,
      user: req.user?._id || null,
      message: err.message || 'Unknown error',
      stack: err.stack,
      endpoint: req.originalUrl || req.url,
      method: req.method,
      statusCode: statusCode,
      requestBody: sanitizeRequestBody(req.body),
      severity: severity
    });
  } catch (error) {
    // Don't throw - just log to console
    console.error('Error logging failed:', error);
  }
}

/**
 * Remove sensitive data from request body before logging
 */
function sanitizeRequestBody(body) {
  if (!body) return null;
  
  const sanitized = { ...body };
  
  // Remove sensitive fields
  const sensitiveFields = ['password', 'token', 'apiKey', 'secret', 'creditCard'];
  sensitiveFields.forEach(field => {
    if (sanitized[field]) {
      sanitized[field] = '[REDACTED]';
    }
  });
  
  return sanitized;
}

// module.exports = errorHandler;