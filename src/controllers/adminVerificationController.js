/**
 * Admin Verification Controller
 * Handles HTTP requests for administrative worker review, approval, and rejection.
 */

const VerificationService = require('../services/verificationService');
const ApiResponse = require('../utils/apiResponse');

class AdminVerificationController {
  /**
   * GET /api/admin/workers/pending-verification
   * List all workers with PENDING verification status
   */
  static async getPendingWorkers(req, res, next) {
    try {
      const result = await VerificationService.getPendingWorkers();
      return ApiResponse.success(res, 'Pending worker verifications retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/admin/workers/:workerId/verification
   * Get complete verification dossier for a specific worker
   */
  static async getWorkerDossier(req, res, next) {
    try {
      const { workerId } = req.params;
      const result = await VerificationService.getWorkerVerificationDossier(workerId);
      return ApiResponse.success(res, 'Worker verification dossier retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/admin/workers/:workerId/verify
   * Approve and verify a worker
   */
  static async verifyWorker(req, res, next) {
    try {
      const { workerId } = req.params;
      const result = await VerificationService.verifyWorker(req.user.id, workerId);
      return ApiResponse.success(res, 'Worker verification approved successfully (Status: VERIFIED)', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/admin/workers/:workerId/reject
   * Reject a worker with reason
   */
  static async rejectWorker(req, res, next) {
    try {
      const { workerId } = req.params;
      const { reason } = req.body;
      const result = await VerificationService.rejectWorker(req.user.id, workerId, reason);
      return ApiResponse.success(res, 'Worker verification rejected successfully (Status: REJECTED)', result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AdminVerificationController;
