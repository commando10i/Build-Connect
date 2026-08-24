/**
 * Review Controller
 * Handles HTTP requests for review creation, public worker review retrieval, and customer review history.
 */

const ReviewService = require('../services/reviewService');
const ApiResponse = require('../utils/apiResponse');

class ReviewController {
  /**
   * Submit a review for a completed job
   * POST /api/reviews
   * Access: CUSTOMER, EMPLOYER
   */
  static async createReview(req, res, next) {
    try {
      const customerId = req.user.id;
      const { jobId, rating, comment } = req.body;

      const result = await ReviewService.createReview({
        customerId,
        jobId,
        rating,
        comment,
      });

      return ApiResponse.success(res, 'Review submitted successfully', result, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get reviews for a specific worker
   * GET /api/reviews/worker/:workerId or GET /api/workers/:workerId/reviews
   * Access: Public / Authenticated
   */
  static async getWorkerReviews(req, res, next) {
    try {
      const { workerId } = req.params;
      const { page, limit } = req.query;

      const result = await ReviewService.getWorkerReviews({
        workerId,
        page,
        limit,
      });

      return ApiResponse.success(res, 'Worker reviews retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get reviews submitted by authenticated customer
   * GET /api/reviews/my
   * Access: CUSTOMER, EMPLOYER
   */
  static async getMyReviews(req, res, next) {
    try {
      const customerId = req.user.id;
      const { page, limit } = req.query;

      const result = await ReviewService.getCustomerReviews({
        customerId,
        page,
        limit,
      });

      return ApiResponse.success(res, 'My submitted reviews retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = ReviewController;
