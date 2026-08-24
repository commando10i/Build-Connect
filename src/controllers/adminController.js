/**
 * Admin Controller
 * Handles user list queries, user account suspension/reactivation, and platform system analytics.
 */

const AdminService = require('../services/adminService');
const ApiResponse = require('../utils/apiResponse');

class AdminController {
  /**
   * Get all registered users
   * GET /api/admin/users
   */
  static async getUsers(req, res, next) {
    try {
      const { role, accountStatus, page, limit } = req.query;

      const result = await AdminService.getUsers({
        role,
        accountStatus,
        page,
        limit,
      });

      return ApiResponse.success(res, 'User list retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update user status (ACTIVE / SUSPENDED)
   * PATCH /api/admin/users/:userId/status
   */
  static async updateUserStatus(req, res, next) {
    try {
      const { userId } = req.params;
      const { accountStatus } = req.body;

      const result = await AdminService.updateUserStatus({
        userId,
        accountStatus,
      });

      return ApiResponse.success(res, `User status updated to '${accountStatus}'`, result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get overall platform analytics summary
   * GET /api/admin/analytics
   */
  static async getAnalytics(req, res, next) {
    try {
      const result = await AdminService.getPlatformAnalytics();

      return ApiResponse.success(res, 'Platform analytics retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AdminController;
