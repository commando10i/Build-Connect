/**
 * Worker Routes
 * Defines all endpoints for worker discovery, public profile, onboarding, skills/services, availability, and documents.
 */

const express = require('express');
const WorkerController = require('../controllers/workerController');
const DiscoveryController = require('../controllers/discoveryController');
const ComparisonController = require('../controllers/comparisonController');
const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const validateRequest = require('../validators/validateRequest');
const { discoveryQueryValidator } = require('../validators/discoveryValidators');
const { comparisonQueryValidator } = require('../validators/comparisonValidators');
const {
  createProfileValidator,
  updateProfileValidator,
  addServiceValidator,
  availabilityValidator,
  documentValidator,
} = require('../validators/workerValidators');

const router = express.Router();

// ==========================================
// 1. HYPER-LOCAL DISCOVERY & COMPARISON (CUSTOMER & EMPLOYER)
// ==========================================

// Discover nearby verified & available workers
router.get(
  '/discover',
  authenticateUser,
  authorizeRoles('CUSTOMER', 'EMPLOYER'),
  discoveryQueryValidator,
  validateRequest,
  DiscoveryController.discover
);

// Compare up to 5 verified workers side-by-side
router.get(
  '/compare',
  authenticateUser,
  authorizeRoles('CUSTOMER', 'EMPLOYER', 'ADMIN'),
  comparisonQueryValidator,
  validateRequest,
  ComparisonController.compare
);

// ==========================================
// 2. WORKER ONBOARDING & PRIVATE PROFILE (WORKER ONLY)
// ==========================================

// Create worker profile
router.post(
  '/profile',
  authenticateUser,
  authorizeRoles('WORKER'),
  createProfileValidator,
  validateRequest,
  WorkerController.createProfile
);

// Get own worker profile
router.get(
  '/me',
  authenticateUser,
  authorizeRoles('WORKER'),
  WorkerController.getMe
);

// Update own worker profile
router.patch(
  '/me',
  authenticateUser,
  authorizeRoles('WORKER'),
  updateProfileValidator,
  validateRequest,
  WorkerController.updateMe
);

// Get verification status summary
router.get(
  '/me/verification-status',
  authenticateUser,
  authorizeRoles('WORKER'),
  WorkerController.getVerificationStatus
);

// ==========================================
// 3. WORKER SERVICES / SKILLS (WORKER ONLY)
// ==========================================

// Get own associated services
router.get(
  '/me/services',
  authenticateUser,
  authorizeRoles('WORKER'),
  WorkerController.getServices
);

// Add a service to worker profile
router.post(
  '/me/services',
  authenticateUser,
  authorizeRoles('WORKER'),
  addServiceValidator,
  validateRequest,
  WorkerController.addService
);

// Remove a service from worker profile
router.delete(
  '/me/services/:serviceId',
  authenticateUser,
  authorizeRoles('WORKER'),
  WorkerController.removeService
);

// ==========================================
// 4. WORKER AVAILABILITY (WORKER ONLY)
// ==========================================

// Get own availability schedule
router.get(
  '/me/availability',
  authenticateUser,
  authorizeRoles('WORKER'),
  WorkerController.getAvailability
);

// Add an availability slot
router.post(
  '/me/availability',
  authenticateUser,
  authorizeRoles('WORKER'),
  availabilityValidator,
  validateRequest,
  WorkerController.addAvailability
);

// Update an availability slot
router.patch(
  '/me/availability/:id',
  authenticateUser,
  authorizeRoles('WORKER'),
  WorkerController.updateAvailability
);

// Delete an availability slot
router.delete(
  '/me/availability/:id',
  authenticateUser,
  authorizeRoles('WORKER'),
  WorkerController.deleteAvailability
);

// ==========================================
// 5. WORKER VERIFICATION DOCUMENTS (WORKER ONLY)
// ==========================================

// Get own submitted documents
router.get(
  '/me/documents',
  authenticateUser,
  authorizeRoles('WORKER'),
  WorkerController.getDocuments
);

// Submit a new verification document
router.post(
  '/me/documents',
  authenticateUser,
  authorizeRoles('WORKER'),
  documentValidator,
  validateRequest,
  WorkerController.submitDocument
);

// Delete a submitted document
router.delete(
  '/me/documents/:id',
  authenticateUser,
  authorizeRoles('WORKER'),
  WorkerController.deleteDocument
);

// ==========================================
// 6. PUBLIC WORKER PROFILE (CUSTOMER, EMPLOYER, ADMIN)
// Note: Placed after literal routes (/discover, /me, /profile)
// ==========================================

const ReviewController = require('../controllers/reviewController');
const { getWorkerReviewsValidator } = require('../validators/reviewValidators');

// Get reviews for a worker
router.get(
  '/:workerId/reviews',
  getWorkerReviewsValidator,
  validateRequest,
  ReviewController.getWorkerReviews
);

router.get(
  '/:workerId',
  authenticateUser,
  authorizeRoles('CUSTOMER', 'EMPLOYER', 'ADMIN'),
  WorkerController.getPublicProfile
);

module.exports = router;
