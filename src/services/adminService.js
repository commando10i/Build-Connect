/**
 * Admin Service
 * Handles user account management, status updates (suspend/reactivate), system analytics, and platform metrics.
 */

const { prisma } = require('../config/database');
const NotificationService = require('./notificationService');
const AppError = require('../utils/appError');

class AdminService {
  /**
   * Get list of registered users with pagination & role filters
   * @param {object} params
   * @param {string} [params.role]
   * @param {string} [params.accountStatus]
   * @param {number} [params.page=1]
   * @param {number} [params.limit=20]
   */
  static async getUsers({ role, accountStatus, page = 1, limit = 20 }) {
    const currentPage = parseInt(page, 10) || 1;
    const currentLimit = parseInt(limit, 10) || 20;
    const skip = (currentPage - 1) * currentLimit;

    const where = {};
    if (role) where.role = role;
    if (accountStatus) where.accountStatus = accountStatus;

    const [users, totalCount] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: currentLimit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          accountStatus: true,
          createdAt: true,
          workerProfile: {
            select: {
              id: true,
              verificationStatus: true,
              averageRating: true,
              totalJobs: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / currentLimit) || 1;

    return {
      users,
      pagination: {
        totalItems: totalCount,
        currentPage,
        pageSize: currentLimit,
        totalPages,
      },
    };
  }

  /**
   * Update user account status (SUSPENDED or ACTIVE)
   * @param {object} params
   * @param {string} params.userId
   * @param {string} params.accountStatus - ACTIVE or SUSPENDED
   */
  static async updateUserStatus({ userId, accountStatus }) {
    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new AppError(`User with ID '${userId}' not found.`, 404);
    }

    if (user.role === 'ADMIN') {
      throw new AppError('Cannot alter status of an Admin account.', 400);
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { accountStatus },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        accountStatus: true,
        updatedAt: true,
      },
    });

    // Notify user of account status change
    await NotificationService.createNotification({
      userId: user.id,
      type: 'SYSTEM_ALERT',
      title: `Account Status: ${accountStatus}`,
      message: `Your account status has been updated to '${accountStatus}'.`,
    });

    return updatedUser;
  }

  /**
   * Get complete platform performance analytics
   */
  static async getPlatformAnalytics() {
    const [
      totalUsers,
      totalWorkers,
      verifiedWorkers,
      totalJobs,
      completedJobs,
      totalDisputes,
      openDisputes,
      paymentStats,
      ratingAgg,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { role: 'WORKER' } }),
      prisma.workerProfile.count({ where: { verificationStatus: 'VERIFIED' } }),
      prisma.job.count(),
      prisma.job.count({ where: { status: 'COMPLETED' } }),
      prisma.dispute.count(),
      prisma.dispute.count({ where: { status: 'OPEN' } }),
      prisma.payment.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { amount: true },
        _count: { id: true },
      }),
      prisma.workerProfile.aggregate({
        where: { verificationStatus: 'VERIFIED' },
        _avg: { averageRating: true },
      }),
    ]);

    const rawRevenue = paymentStats._sum.amount ? parseFloat(paymentStats._sum.amount) : 0.0;

    return {
      overview: {
        totalUsers,
        totalWorkers,
        verifiedWorkers,
        verificationRate: totalWorkers > 0 ? `${Math.round((verifiedWorkers / totalWorkers) * 100)}%` : '0%',
      },
      jobs: {
        totalJobs,
        completedJobs,
        completionRate: totalJobs > 0 ? `${Math.round((completedJobs / totalJobs) * 100)}%` : '0%',
      },
      financials: {
        totalCompletedPayments: paymentStats._count.id || 0,
        totalProcessedVolume: rawRevenue,
      },
      quality: {
        totalDisputes,
        openDisputes,
        averageWorkerRating: ratingAgg._avg.averageRating ? Math.round(ratingAgg._avg.averageRating * 10) / 10 : 0.0,
      },
    };
  }
}

module.exports = AdminService;
