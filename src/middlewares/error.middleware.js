// middlewares/error.middleware.js
const ApiError = require('../utils/ApiError');

module.exports = (err, req, res, next) => {
  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(e => e.message);
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors
    });
  }

  // Duplicate key
  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'Duplicate record exists',
      errors: err.keyValue
    });
  }

  // Custom ApiError
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      errors: err.errors
    });
  }

  // Fallback
  console.error(err);
  res.status(500).json({
    success: false,
    message: 'Internal server error'
  });
};
