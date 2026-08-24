/**
 * Dispute Controller
 * Handles HTTP requests for raising job disputes, retrieving user disputes, and admin dispute resolution.
 */

const DisputeService = require('../services/disputeService');
const ApiResponse = require('../utils/apiResponse');

class DisputeController {
  /**
   * Raise a dispute for a job
   * POST /api/disputes
   */
  static async createDispute(req, res, next) {
    try {
      const userId = req.user.id;
      const { jobId, reason, description } = req.body;

      const result = await DisputeService.createDispute({
        userId,
        jobId,
        reason,
        description,
      });

      return ApiResponse.success(res, 'Dispute submitted successfully', result, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user's disputes
   * GET /api/disputes/my
   */
  static async getMyDisputes(req, res, next) {
    try {
      const userId = req.user.id;
      const result = await DisputeService.getUserDisputes(userId);

      return ApiResponse.success(res, 'My disputes retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: List all platform disputes
   * GET /api/admin/disputes
   */
  static async getAllDisputes(req, res, next) {
    try {
      const { status, page, limit } = req.query;

      const result = await DisputeService.getAllDisputes({
        status,
        page,
        limit,
      });

      return ApiResponse.success(res, 'All platform disputes retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Update/resolve a dispute
   * PATCH /api/admin/disputes/:id/resolve
   */
  static async resolveDispute(req, res, next) {
    try {
      const { id } = req.params;
      const { status, resolution } = req.body;

      const result = await DisputeService.resolveDispute({
        disputeId: id,
        status,
        resolution,
      });

      return ApiResponse.success(res, 'Dispute status updated successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = DisputeController;
