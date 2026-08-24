/**
 * Admin Routes
 * Defines administrative verification, user management, dispute resolution, and system analytics endpoints.
 * All routes require authentication and the ADMIN role.
 */

const express = require('express');
const AdminVerificationController = require('../controllers/adminVerificationController');
const AdminController = require('../controllers/adminController');
const DisputeController = require('../controllers/disputeController');
const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const validateRequest = require('../validators/validateRequest');
const {
  rejectWorkerValidator,
  workerIdParamValidator,
} = require('../validators/verificationValidators');
const { resolveDisputeValidator } = require('../validators/disputeValidators');

const router = express.Router();

// Apply Authentication & Admin Role Restriction to ALL routes in this router
router.use(authenticateUser, authorizeRoles('ADMIN'));

// ==========================================
// 1. WORKER VERIFICATION WORKFLOW
// ==========================================

// List all workers pending verification
router.get('/workers/pending-verification', AdminVerificationController.getPendingWorkers);

// Get complete verification dossier for a worker
router.get('/workers/:workerId/verification', workerIdParamValidator, validateRequest, AdminVerificationController.getWorkerDossier);

// Approve a worker (VERIFIED)
router.patch('/workers/:workerId/verify', workerIdParamValidator, validateRequest, AdminVerificationController.verifyWorker);

// Reject a worker with reason (REJECTED)
router.patch('/workers/:workerId/reject', rejectWorkerValidator, validateRequest, AdminVerificationController.rejectWorker);

// ==========================================
// 2. USER MANAGEMENT WORKFLOW
// ==========================================

// List registered users with pagination & role filters
router.get('/users', AdminController.getUsers);

// Update user status (ACTIVE / SUSPENDED)
router.patch('/users/:userId/status', AdminController.updateUserStatus);

// ==========================================
// 3. DISPUTE RESOLUTION WORKFLOW
// ==========================================

// List all platform disputes
router.get('/disputes', DisputeController.getAllDisputes);

// Resolve or update dispute status
router.patch(
  '/disputes/:id/resolve',
  resolveDisputeValidator,
  validateRequest,
  DisputeController.resolveDispute
);

// ==========================================
// 4. PLATFORM SYSTEM ANALYTICS
// ==========================================

// Get platform metrics summary
router.get('/analytics', AdminController.getAnalytics);

module.exports = router;
