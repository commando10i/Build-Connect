/**
 * Authentication Controller
 * Handles HTTP requests for authentication and authorization.
 */

const AuthService = require('../services/authService');
const ApiResponse = require('../utils/apiResponse');

class AuthController {
  /**
   * POST /api/auth/register
   * Register a new user (CUSTOMER, WORKER, EMPLOYER)
   */
  static async register(req, res, next) {
    try {
      const { name, email, phone, password, role } = req.body;
      const result = await AuthService.registerUser({
        name,
        email,
        phone,
        password,
        role,
      });

      return ApiResponse.success(
        res,
        'User registered successfully',
        result,
        201
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/login
   * Authenticate user and return JWT
   */
  static async login(req, res, next) {
    try {
      const { email, password } = req.body;
      const result = await AuthService.loginUser({ email, password });

      return ApiResponse.success(
        res,
        'Login successful',
        result,
        200
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/auth/me
   * Retrieve current authenticated user profile
   */
  static async getMe(req, res, next) {
    try {
      return ApiResponse.success(
        res,
        'Current user profile retrieved successfully',
        { user: req.user },
        200
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/auth/logout
   * Client-side token invalidation acknowledgment
   */
  static async logout(req, res, next) {
    try {
      return ApiResponse.success(
        res,
        'Logged out successfully. Please remove token on client side.',
        null,
        200
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/auth/test
   * Protected development test endpoint for verifying JWT authentication
   */
  static async testAuth(req, res, next) {
    try {
      return ApiResponse.success(
        res,
        'Authentication successful',
        {
          userId: req.user.id,
          role: req.user.role,
        },
        200
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/auth/test/:role
   * Protected development test endpoint for verifying RBAC
   */
  static async testRole(req, res, next) {
    try {
      return ApiResponse.success(
        res,
        `Access granted for role: ${req.user.role}`,
        {
          userId: req.user.id,
          role: req.user.role,
        },
        200
      );
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AuthController;
