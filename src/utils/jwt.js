/**
 * JWT Utility Functions
 * Handles token generation and verification using jsonwebtoken.
 */

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('./appError');

class JwtUtils {
  /**
   * Generate a signed JWT token
   * @param {object} payload - Minimal payload, e.g. { userId, role }
   * @param {string} [expiresIn] - Optional custom expiration override
   * @returns {string} Signed JWT token
   */
  static generateToken(payload, expiresIn = env.JWT_EXPIRES_IN) {
    if (!env.JWT_SECRET) {
      throw new AppError('JWT_SECRET is not configured on the server', 500);
    }

    return jwt.sign(payload, env.JWT_SECRET, {
      expiresIn,
    });
  }

  /**
   * Verify and decode a JWT token
   * @param {string} token - Raw JWT token string
   * @returns {object} Decoded token payload
   */
  static verifyToken(token) {
    if (!env.JWT_SECRET) {
      throw new AppError('JWT_SECRET is not configured on the server', 500);
    }

    try {
      return jwt.verify(token, env.JWT_SECRET);
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw new AppError('Authentication token has expired. Please log in again.', 401);
      }
      if (error.name === 'JsonWebTokenError') {
        throw new AppError('Invalid authentication token.', 401);
      }
      throw new AppError('Authentication failed.', 401);
    }
  }
}

module.exports = JwtUtils;
