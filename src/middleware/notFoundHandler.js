/**
 * 404 Route Not Found Middleware
 * Intercepts unhandled HTTP requests and returns a structured 404 response.
 */

const ApiResponse = require('../utils/apiResponse');

const notFoundHandler = (req, res) => {
  return ApiResponse.error(
    res,
    `Route ${req.method} ${req.originalUrl} not found`,
    'RESOURCE_NOT_FOUND',
    404
  );
};

module.exports = notFoundHandler;
