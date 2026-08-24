/**
 * Reusable Request Validation Middleware
 * Checks express-validator validation results and formats errors cleanly.
 */

const { validationResult } = require('express-validator');
const ApiResponse = require('../utils/apiResponse');

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map((err) => ({
      field: err.path || err.param,
      message: err.msg,
      value: err.value,
    }));

    return ApiResponse.error(
      res,
      'Validation failed for request parameters',
      formattedErrors,
      400
    );
  }

  next();
};

module.exports = validateRequest;
