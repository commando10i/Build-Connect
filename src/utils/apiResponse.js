/**
 * Standardized API Response Helper
 * Enforces uniform response envelopes across all controllers.
 */

class ApiResponse {
  /**
   * Send a successful JSON response
   * @param {import('express').Response} res
   * @param {string} message
   * @param {any} data
   * @param {number} statusCode
   */
  static success(res, message = 'Request successful', data = null, statusCode = 200) {
    const responseBody = {
      success: true,
      message,
    };

    if (data !== null && data !== undefined) {
      responseBody.data = data;
    }

    return res.status(statusCode).json(responseBody);
  }

  /**
   * Send an error JSON response
   * @param {import('express').Response} res
   * @param {string} message
   * @param {any} error
   * @param {number} statusCode
   */
  static error(res, message = 'Something went wrong', error = null, statusCode = 500) {
    const responseBody = {
      success: false,
      message,
    };

    if (error !== null && error !== undefined) {
      responseBody.error = error;
    }

    return res.status(statusCode).json(responseBody);
  }
}

module.exports = ApiResponse;
