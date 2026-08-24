/**
 * Notification Service
 * Manages in-app notification creation, user retrieval, and read status updates.
 */

const { prisma } = require('../config/database');
const AppError = require('../utils/appError');

class NotificationService {
  /**
   * Create and deliver an in-app notification to a user
   * @param {object} params
   * @param {string} params.userId - Target user UUID
   * @param {string} params.type - NotificationType enum (JOB_UPDATE, PAYMENT_UPDATE, VERIFICATION_UPDATE, SYSTEM_ALERT)
   * @param {string} params.title - Short title summary
   * @param {string} params.message - Full notification body message
   */
  static async createNotification({ userId, type, title, message }) {
    if (!userId || !type || !message) return null;

    try {
      return await prisma.notification.create({
        data: {
          userId,
          type,
          title: title || null,
          message,
          isRead: false,
        },
      });
    } catch (error) {
      // Non-blocking notification emission failure log
      console.error(`Failed to create notification for user ${userId}:`, error.message);
      return null;
    }
  }

  /**
   * Get paginated notifications for authenticated user
   * @param {object} params
   * @param {string} params.userId
   * @param {boolean} [params.unreadOnly=false]
   * @param {number} [params.page=1]
   * @param {number} [params.limit=20]
   */
  static async getUserNotifications({ userId, unreadOnly = false, page = 1, limit = 20 }) {
    const currentPage = parseInt(page, 10) || 1;
    const currentLimit = parseInt(limit, 10) || 20;
    const skip = (currentPage - 1) * currentLimit;

    const where = { userId };
    if (unreadOnly) {
      where.isRead = false;
    }

    const [notifications, totalCount, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        skip,
        take: currentLimit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    const totalPages = Math.ceil(totalCount / currentLimit) || 1;

    return {
      notifications,
      unreadCount,
      pagination: {
        totalItems: totalCount,
        currentPage,
        pageSize: currentLimit,
        totalPages,
      },
    };
  }

  /**
   * Mark a single notification as read
   * @param {object} params
   * @param {string} params.notificationId
   * @param {string} params.userId
   */
  static async markAsRead({ notificationId, userId }) {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!notification) {
      throw new AppError(`Notification with ID '${notificationId}' not found.`, 404);
    }

    if (notification.userId !== userId) {
      throw new AppError('You can only modify your own notifications.', 403);
    }

    return await prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
  }

  /**
   * Mark all notifications as read for a user
   * @param {string} userId
   */
  static async markAllAsRead(userId) {
    const result = await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    return {
      message: 'All notifications marked as read',
      updatedCount: result.count,
    };
  }
}

module.exports = NotificationService;
