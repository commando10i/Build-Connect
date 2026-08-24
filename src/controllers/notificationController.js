/**
 * Notification Controller
 * Handles HTTP requests for listing notifications, marking notifications read, and batch read updates.
 */

const NotificationService = require('../services/notificationService');
const ApiResponse = require('../utils/apiResponse');

class NotificationController {
  /**
   * Get user notifications
   * GET /api/notifications
   */
  static async getNotifications(req, res, next) {
    try {
      const userId = req.user.id;
      const { unreadOnly, page, limit } = req.query;

      const result = await NotificationService.getUserNotifications({
        userId,
        unreadOnly: unreadOnly === 'true',
        page,
        limit,
      });

      return ApiResponse.success(res, 'Notifications retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Mark single notification as read
   * PATCH /api/notifications/:id/read
   */
  static async markAsRead(req, res, next) {
    try {
      const userId = req.user.id;
      const { id } = req.params;

      const result = await NotificationService.markAsRead({
        notificationId: id,
        userId,
      });

      return ApiResponse.success(res, 'Notification marked as read', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Mark all notifications as read
   * PATCH /api/notifications/read-all
   */
  static async markAllAsRead(req, res, next) {
    try {
      const userId = req.user.id;
      const result = await NotificationService.markAllAsRead(userId);

      return ApiResponse.success(res, result.message, result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = NotificationController;
