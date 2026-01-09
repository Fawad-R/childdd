// ============================================================================
// UTILS
// ============================================================================

// utils/response.js
class ApiResponse {
  static success(res, data, message = 'Success', statusCode = 200) {
    return res.status(statusCode).json({
      success: true,
      message,
      data
    });
  }
  
  static error(res, message = 'Error', statusCode = 500, errors = null) {
    return res.status(statusCode).json({
      success: false,
      message,
      ...(errors && { errors })
    });
  }
  
  static created(res, data, message = 'Created successfully') {
    return this.success(res, data, message, 201);
  }
  
  static unauthorized(res, message = 'Unauthorized') {
    return this.error(res, message, 401);
  }
  
  static forbidden(res, message = 'Forbidden') {
    return this.error(res, message, 403);
  }
  
  static notFound(res, message = 'Not found') {
    return this.error(res, message, 404);
  }
  
  static badRequest(res, message = 'Bad request', errors = null) {
    return this.error(res, message, 400, errors);
  }
}

module.exports = ApiResponse;

// utils/validators.js
const { body, param, query, validationResult } = require('express-validator');

// Validation middleware
exports.validate = (req, res, next) => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  next();
};

// Common validators
exports.emailValidator = body('email')
  .isEmail()
  .normalizeEmail()
  .withMessage('Please provide a valid email');

exports.passwordValidator = body('password')
  .isLength({ min: 8 })
  .withMessage('Password must be at least 8 characters')
  .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
  .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number');

exports.mongoIdValidator = (field = 'id') => 
  param(field)
    .isMongoId()
    .withMessage('Invalid ID format');

exports.paginationValidator = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
];

// User registration validator
exports.registerValidator = [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('role').isIn(['admin', 'staff', 'parent']),
  body('profile.firstName').notEmpty().trim(),
  body('profile.lastName').notEmpty().trim(),
  body('tenantId').optional().isMongoId()
];

// Login validator
exports.loginValidator = [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty()
];

// Child creation validator
exports.childValidator = [
  body('profile.firstName').notEmpty().trim(),
  body('profile.lastName').notEmpty().trim(),
  body('profile.dateOfBirth').isDate(),
  body('parents').isArray({ min: 1 }),
  body('parents.*.userId').isMongoId(),
  body('parents.*.relationship').isIn(['mother', 'father', 'guardian', 'other'])
];

// Attendance validator
exports.attendanceValidator = [
  body('childId').isMongoId(),
  body('date').isDate(),
  body('status').isIn(['present', 'absent', 'late', 'excused', 'sick', 'vacation'])
];
