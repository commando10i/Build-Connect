/**
 * Custom Application Error Class
 * Represents operational, known errors with HTTP status codes.
 */

class AppError extends Error {
  /**
   * @param {string} message - Error explanation
   * @param {number} statusCode - HTTP status code (e.g., 400, 401, 403, 404, 409, 500)
   * @param {any} details - Additional structured error context (optional)
   */
  constructor(message, statusCode = 500, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    this.details = details;

    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
