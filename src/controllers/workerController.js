/**
 * Worker Controller
 * Handles HTTP requests for worker onboarding, profile, services, availability, and documents.
 */

const WorkerService = require('../services/workerService');
const DocumentService = require('../services/documentService');
const ApiResponse = require('../utils/apiResponse');

class WorkerController {
  /**
   * POST /api/workers/profile
   * Create worker profile for authenticated user
   */
  static async createProfile(req, res, next) {
    try {
      const result = await WorkerService.createProfile(req.user.id, req.body);
      return ApiResponse.success(res, 'Worker profile created successfully', result, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/workers/me
   * Retrieve own worker profile with services and availability
   */
  static async getMe(req, res, next) {
    try {
      const result = await WorkerService.getProfileByUserId(req.user.id);
      return ApiResponse.success(res, 'Worker profile retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/workers/:workerId
   * Retrieve safe public profile of a worker (Customer/Employer view)
   */
  static async getPublicProfile(req, res, next) {
    try {
      const { workerId } = req.params;
      const result = await WorkerService.getPublicProfileById(workerId);
      return ApiResponse.success(res, 'Public worker profile retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/workers/me
   * Update own worker profile
   */
  static async updateMe(req, res, next) {
    try {
      const result = await WorkerService.updateProfile(req.user.id, req.body);
      return ApiResponse.success(res, 'Worker profile updated successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/workers/me/services
   * Add a service to worker profile
   */
  static async addService(req, res, next) {
    try {
      const { serviceId, customRate, experienceMonths } = req.body;
      const result = await WorkerService.addService(req.user.id, serviceId, customRate, experienceMonths);
      return ApiResponse.success(res, 'Service added successfully to your profile', result, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/workers/me/services/:serviceId
   * Remove a service from worker profile
   */
  static async removeService(req, res, next) {
    try {
      const { serviceId } = req.params;
      const result = await WorkerService.removeService(req.user.id, serviceId);
      return ApiResponse.success(res, result.message, null, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/workers/me/services
   * Get all services associated with worker profile
   */
  static async getServices(req, res, next) {
    try {
      const result = await WorkerService.getWorkerServices(req.user.id);
      return ApiResponse.success(res, 'Worker services retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/workers/me/availability
   * Add an availability schedule slot
   */
  static async addAvailability(req, res, next) {
    try {
      const result = await WorkerService.addAvailability(req.user.id, req.body);
      return ApiResponse.success(res, 'Availability slot added successfully', result, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/workers/me/availability/:id
   * Update an availability schedule slot
   */
  static async updateAvailability(req, res, next) {
    try {
      const { id } = req.params;
      const result = await WorkerService.updateAvailability(req.user.id, id, req.body);
      return ApiResponse.success(res, 'Availability slot updated successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/workers/me/availability/:id
   * Delete an availability schedule slot
   */
  static async deleteAvailability(req, res, next) {
    try {
      const { id } = req.params;
      const result = await WorkerService.deleteAvailability(req.user.id, id);
      return ApiResponse.success(res, result.message, null, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/workers/me/availability
   * Get all availability slots
   */
  static async getAvailability(req, res, next) {
    try {
      const result = await WorkerService.getWorkerAvailability(req.user.id);
      return ApiResponse.success(res, 'Worker availability schedule retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/workers/me/documents
   * Submit a verification document
   */
  static async submitDocument(req, res, next) {
    try {
      const result = await DocumentService.submitDocument(req.user.id, req.body);
      return ApiResponse.success(res, 'Verification document submitted successfully (Status: PENDING)', result, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/workers/me/documents
   * Get all submitted documents
   */
  static async getDocuments(req, res, next) {
    try {
      const result = await DocumentService.getWorkerDocuments(req.user.id);
      return ApiResponse.success(res, 'Worker documents retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/workers/me/documents/:id
   * Delete a submitted document
   */
  static async deleteDocument(req, res, next) {
    try {
      const { id } = req.params;
      const result = await DocumentService.deleteDocument(req.user.id, id);
      return ApiResponse.success(res, result.message, null, 200);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/workers/me/verification-status
   * Get verification status summary
   */
  static async getVerificationStatus(req, res, next) {
    try {
      const result = await DocumentService.getVerificationStatus(req.user.id);
      return ApiResponse.success(res, 'Verification status summary retrieved successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = WorkerController;
