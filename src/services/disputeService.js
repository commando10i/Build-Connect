/**
 * Dispute Service
 * Manages customer/worker job dispute filings, status updates, and admin dispute resolutions.
 */

const { prisma } = require('../config/database');
const NotificationService = require('./notificationService');
const AppError = require('../utils/appError');

class DisputeService {
  /**
   * Raise a new job dispute (Customer, Employer, or Worker)
   * @param {object} params
   * @param {string} params.userId - Authenticated user UUID
   * @param {string} params.jobId - Target booking UUID
   * @param {string} params.reason - Short reason title
   * @param {string} params.description - Full description of issue
   */
  static async createDispute({ userId, jobId, reason, description }) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        dispute: true,
        worker: true,
      },
    });

    if (!job) {
      throw new AppError(`Job with ID '${jobId}' not found.`, 404);
    }

    // Verify user is either the booking customer or assigned worker
    const isCustomer = job.customerId === userId;
    const isWorker = job.worker && job.worker.userId === userId;

    if (!isCustomer && !isWorker) {
      throw new AppError('You can only raise disputes for jobs you are directly involved in.', 403);
    }

    if (job.dispute) {
      throw new AppError('A dispute has already been raised for this job.', 400);
    }

    try {
      const [dispute] = await prisma.$transaction([
        prisma.dispute.create({
          data: {
            jobId: job.id,
            raisedById: userId,
            reason: reason.trim(),
            description: description.trim(),
            status: 'OPEN',
          },
        }),
        // Flag job status as DISPUTED if active
        prisma.job.update({
          where: { id: job.id },
          data: { status: 'DISPUTED' },
        }),
      ]);

      // Emit notification to counterparty
      const counterpartyUserId = isCustomer ? (job.worker ? job.worker.userId : null) : job.customerId;
      if (counterpartyUserId) {
        await NotificationService.createNotification({
          userId: counterpartyUserId,
          type: 'SYSTEM_ALERT',
          title: 'Job Dispute Raised',
          message: `A dispute has been raised for job '${job.id}': ${reason}`,
        });
      }

      return dispute;
    } catch (error) {
      if (error.code === 'P2002') {
        throw new AppError('A dispute has already been raised for this job.', 400);
      }
      throw error;
    }
  }

  /**
   * Get disputes associated with authenticated user
   * @param {string} userId
   */
  static async getUserDisputes(userId) {
    return await prisma.dispute.findMany({
      where: {
        OR: [
          { raisedById: userId },
          { job: { customerId: userId } },
          { job: { worker: { userId } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        job: {
          select: {
            id: true,
            status: true,
            service: { select: { name: true } },
          },
        },
      },
    });
  }

  /**
   * Get all platform disputes for Admin Dashboard
   * @param {object} params
   * @param {string} [params.status] - Optional filter (OPEN, UNDER_REVIEW, RESOLVED, REJECTED)
   * @param {number} [params.page=1]
   * @param {number} [params.limit=10]
   */
  static async getAllDisputes({ status, page = 1, limit = 10 }) {
    const currentPage = parseInt(page, 10) || 1;
    const currentLimit = parseInt(limit, 10) || 10;
    const skip = (currentPage - 1) * currentLimit;

    const where = {};
    if (status) {
      where.status = status;
    }

    const [disputes, totalCount] = await Promise.all([
      prisma.dispute.findMany({
        where,
        skip,
        take: currentLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          raisedBy: { select: { id: true, name: true, role: true } },
          job: {
            select: {
              id: true,
              customerId: true,
              workerId: true,
              status: true,
              service: { select: { name: true } },
            },
          },
        },
      }),
      prisma.dispute.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / currentLimit) || 1;

    return {
      disputes,
      pagination: {
        totalItems: totalCount,
        currentPage,
        pageSize: currentLimit,
        totalPages,
      },
    };
  }

  /**
   * Resolve a dispute (Admin action)
   * @param {object} params
   * @param {string} params.disputeId
   * @param {string} params.status - UNDER_REVIEW, RESOLVED, REJECTED
   * @param {string} [params.resolution]
   */
  static async resolveDispute({ disputeId, status, resolution }) {
    const dispute = await prisma.dispute.findUnique({
      where: { id: disputeId },
      include: { job: { include: { worker: true } } },
    });

    if (!dispute) {
      throw new AppError(`Dispute with ID '${disputeId}' not found.`, 404);
    }

    const cleanResolution = resolution ? resolution.trim() : null;
    const isFinalized = status === 'RESOLVED' || status === 'REJECTED';

    const updatedDispute = await prisma.dispute.update({
      where: { id: disputeId },
      data: {
        status,
        resolution: cleanResolution,
        resolvedAt: isFinalized ? new Date() : dispute.resolvedAt,
      },
    });

    // Notify parties of resolution update
    await NotificationService.createNotification({
      userId: dispute.raisedById,
      type: 'SYSTEM_ALERT',
      title: `Dispute Status: ${status}`,
      message: `Your dispute for job '${dispute.jobId}' has been updated to '${status}'. ${cleanResolution || ''}`,
    });

    return updatedDispute;
  }
}

module.exports = DisputeService;
