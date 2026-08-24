/**
 * Job Controller
 * Handles HTTP requests for booking creation, lifecycle transitions, material billing, and job management.
 */

const JobService = require('../services/jobService');
const ApiResponse = require('../utils/apiResponse');

class JobController {
  /**
   * POST /api/jobs
   * Create a new booking request (Customer / Employer)
   */
  static async createJob(req, res, next) {
    try {
      const result = await JobService.createJob({
        customerUserId: req.user.id,
        ...req.body,
      });
      return ApiResponse.success(res, 'Booking created successfully', result, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/jobs/customer
   * Retrieve all bookings belonging to authenticated customer
   */
  static async getCustomerJobs(req, res, next) {
    try {
      const result = await JobService.getCustomerJobs(req.user.id, req.query.status);
      return ApiResponse.success(res, 'Customer jobs retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/jobs/worker
   * Retrieve all bookings assigned to authenticated worker
   */
  static async getWorkerJobs(req, res, next) {
    try {
      const result = await JobService.getWorkerJobs(req.user.id, req.query.status);
      return ApiResponse.success(res, 'Worker jobs retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/jobs/:jobId
   * Retrieve details for a single booking with ownership checks
   */
  static async getJobById(req, res, next) {
    try {
      const result = await JobService.getJobById(req.params.jobId, req.user);
      return ApiResponse.success(res, 'Job details retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/jobs/:jobId/accept
   * Assigned worker accepts pending job
   */
  static async acceptJob(req, res, next) {
    try {
      const result = await JobService.acceptJob(req.params.jobId, req.user.id);
      return ApiResponse.success(res, 'Job accepted successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/jobs/:jobId/reject
   * Assigned worker rejects pending job
   */
  static async rejectJob(req, res, next) {
    try {
      const result = await JobService.rejectJob(req.params.jobId, req.user.id, req.body?.reason);
      return ApiResponse.success(res, 'Job rejected successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/jobs/:jobId/start
   * Assigned worker starts accepted job
   */
  static async startJob(req, res, next) {
    try {
      const result = await JobService.startJob(req.params.jobId, req.user.id);
      return ApiResponse.success(res, 'Job started successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/jobs/:jobId/complete
   * Assigned worker marks work as completed
   */
  static async completeJob(req, res, next) {
    try {
      const result = await JobService.completeJob(req.params.jobId, req.user.id);
      return ApiResponse.success(res, 'Work marked completed successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/jobs/:jobId/confirm-completion
   * Customer confirms job completion (increments worker totalJobs)
   */
  static async confirmCompletion(req, res, next) {
    try {
      const result = await JobService.confirmJobCompletion(req.params.jobId, req.user.id);
      return ApiResponse.success(res, 'Job completion confirmed successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/jobs/:jobId/cancel
   * Customer or worker cancels booking
   */
  static async cancelJob(req, res, next) {
    try {
      const result = await JobService.cancelJob(req.params.jobId, req.user, req.body?.reason);
      return ApiResponse.success(res, 'Job cancelled successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/jobs/:jobId/material-bill
   * Worker attaches material bill & cost breakdown
   */
  static async attachMaterialBill(req, res, next) {
    try {
      const workerUserId = req.user.id;
      const { jobId } = req.params;
      const { materialCost, materialBillUrl, materialBillNotes } = req.body;

      const result = await JobService.attachMaterialBill({
        workerUserId,
        jobId,
        materialCost,
        materialBillUrl,
        materialBillNotes,
      });

      return ApiResponse.success(res, 'Material bill attached successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = JobController;
