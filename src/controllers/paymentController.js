/**
 * Payment Controller
 * Handles HTTP requests for payment initiation, confirmation, job payment retrieval, and user transaction history.
 */

const PaymentService = require('../services/paymentService');
const ApiResponse = require('../utils/apiResponse');

class PaymentController {
  /**
   * Initiate job payment
   * POST /api/payments
   */
  static async initiatePayment(req, res, next) {
    try {
      const customerId = req.user.id;
      const { jobId, amount, paymentMethod } = req.body;

      const result = await PaymentService.initiatePayment({
        customerId,
        jobId,
        amount,
        paymentMethod,
      });

      return ApiResponse.success(res, 'Payment transaction initiated successfully', result, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Confirm/complete payment
   * PATCH /api/payments/:id/confirm
   */
  static async confirmPayment(req, res, next) {
    try {
      const customerId = req.user.id;
      const { id } = req.params;
      const { transactionId } = req.body;

      const result = await PaymentService.confirmPayment({
        customerId,
        paymentId: id,
        transactionId,
      });

      return ApiResponse.success(res, 'Payment confirmed successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get payment details for a job
   * GET /api/payments/job/:jobId
   */
  static async getJobPayment(req, res, next) {
    try {
      const userId = req.user.id;
      const { jobId } = req.params;

      const result = await PaymentService.getJobPayment({ jobId, userId });

      return ApiResponse.success(res, 'Job payment details retrieved', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user payment transaction history
   * GET /api/payments/my
   */
  static async getMyPayments(req, res, next) {
    try {
      const userId = req.user.id;
      const { page, limit } = req.query;

      const result = await PaymentService.getUserPayments({
        userId,
        page,
        limit,
      });

      return ApiResponse.success(res, 'User payment history retrieved', result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PaymentController;
