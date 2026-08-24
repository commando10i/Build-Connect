/**
 * Payment Service
 * Handles job payment initiation, status confirmation, transaction tracking, and payment history queries.
 */

const { prisma } = require('../config/database');
const NotificationService = require('./notificationService');
const AppError = require('../utils/appError');

class PaymentService {
  /**
   * Initiate payment for a completed or work-completed job
   * @param {object} params
   * @param {string} params.customerId - Authenticated customer UUID
   * @param {string} params.jobId - Target job UUID
   * @param {number} [params.amount] - Payment amount (defaults to job estimated/final price)
   * @param {string} [params.paymentMethod='UPI'] - Payment method (CASH, UPI, CARD, etc.)
   */
  static async initiatePayment({ customerId, jobId, amount, paymentMethod = 'UPI' }) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        payment: true,
        worker: true,
      },
    });

    if (!job) {
      throw new AppError(`Job with ID '${jobId}' not found.`, 404);
    }

    if (job.customerId !== customerId) {
      throw new AppError('You can only initiate payments for your own jobs.', 403);
    }

    if (job.status !== 'WORK_COMPLETED' && job.status !== 'COMPLETED') {
      throw new AppError(`Payment can only be initiated for completed jobs. Current status is '${job.status}'.`, 400);
    }

    if (!job.workerId || !job.worker) {
      throw new AppError('Cannot process payment for a job without an assigned worker.', 400);
    }

    if (job.payment) {
      throw new AppError('A payment transaction has already been initiated for this job.', 400);
    }

    // Determine amount
    const payAmount =
      amount !== undefined && amount !== null
        ? parseFloat(amount)
        : job.finalPrice !== null
        ? parseFloat(job.finalPrice)
        : job.estimatedPrice !== null
        ? parseFloat(job.estimatedPrice)
        : 500.0;

    const txnId = `TXN-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      const payment = await prisma.payment.create({
        data: {
          jobId: job.id,
          customerId: customerId,
          workerId: job.workerId,
          amount: payAmount,
          transactionId: txnId,
          paymentMethod: paymentMethod || 'UPI',
          status: 'PENDING',
        },
        include: {
          job: {
            select: {
              id: true,
              service: { select: { name: true } },
            },
          },
        },
      });

      // Emit notification to worker
      await NotificationService.createNotification({
        userId: job.worker.userId,
        type: 'PAYMENT_UPDATE',
        title: 'Payment Initiated',
        message: `Customer initiated payment of ₹${payAmount} for ${job.service?.name || 'service'}. Transaction ID: ${txnId}`,
      });

      return payment;
    } catch (error) {
      if (error.code === 'P2002') {
        throw new AppError('A payment transaction has already been initiated for this job.', 400);
      }
      throw error;
    }
  }

  /**
   * Confirm/complete a payment transaction
   * @param {object} params
   * @param {string} params.customerId
   * @param {string} params.paymentId
   * @param {string} [params.transactionId]
   */
  static async confirmPayment({ customerId, paymentId, transactionId }) {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        job: { select: { id: true, service: { select: { name: true } } } },
        worker: { select: { userId: true } },
      },
    });

    if (!payment) {
      throw new AppError(`Payment record with ID '${paymentId}' not found.`, 404);
    }

    if (payment.customerId !== customerId) {
      throw new AppError('You can only confirm payments for your own bookings.', 403);
    }

    if (payment.status === 'COMPLETED') {
      throw new AppError('Payment is already completed.', 400);
    }

    const updatedPayment = await prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'COMPLETED',
        transactionId: transactionId || payment.transactionId,
      },
    });

    // Notify worker of completed payment
    if (payment.worker) {
      await NotificationService.createNotification({
        userId: payment.worker.userId,
        type: 'PAYMENT_UPDATE',
        title: 'Payment Completed',
        message: `Payment of ₹${payment.amount} for ${payment.job?.service?.name || 'job'} has been successfully confirmed.`,
      });
    }

    return updatedPayment;
  }

  /**
   * Get payment details for a specific job
   * @param {object} params
   * @param {string} params.jobId
   * @param {string} params.userId
   */
  static async getJobPayment({ jobId, userId }) {
    const payment = await prisma.payment.findUnique({
      where: { jobId },
      include: {
        job: { select: { id: true, status: true } },
        customer: { select: { id: true, name: true } },
        worker: { include: { user: { select: { id: true, name: true } } } },
      },
    });

    if (!payment) {
      throw new AppError(`No payment record found for job '${jobId}'.`, 404);
    }

    // Access control: Only customer, assigned worker, or admin
    const isCustomer = payment.customerId === userId;
    const isWorker = payment.worker && payment.worker.userId === userId;

    if (!isCustomer && !isWorker) {
      throw new AppError('You are not authorized to view this payment record.', 403);
    }

    return payment;
  }

  /**
   * Get user payment history
   * @param {object} params
   * @param {string} params.userId
   * @param {number} [params.page=1]
   * @param {number} [params.limit=10]
   */
  static async getUserPayments({ userId, page = 1, limit = 10 }) {
    const currentPage = parseInt(page, 10) || 1;
    const currentLimit = parseInt(limit, 10) || 10;
    const skip = (currentPage - 1) * currentLimit;

    // Check if user is customer or worker
    const workerProfile = await prisma.workerProfile.findUnique({ where: { userId } });

    const where = {
      OR: [
        { customerId: userId },
        ...(workerProfile ? [{ workerId: workerProfile.id }] : []),
      ],
    };

    const [payments, totalCount] = await Promise.all([
      prisma.payment.findMany({
        where,
        skip,
        take: currentLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          job: { select: { id: true, service: { select: { name: true } } } },
          customer: { select: { id: true, name: true } },
        },
      }),
      prisma.payment.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / currentLimit) || 1;

    return {
      payments,
      pagination: {
        totalItems: totalCount,
        currentPage,
        pageSize: currentLimit,
        totalPages,
      },
    };
  }
}

module.exports = PaymentService;
