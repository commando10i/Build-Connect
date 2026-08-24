/**
 * Job Routes
 * Defines all endpoints for booking creation, customer/worker list queries, material billing, and controlled lifecycle transitions.
 */

const express = require('express');
const JobController = require('../controllers/jobController');
const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const validateRequest = require('../validators/validateRequest');
const {
  createJobValidator,
  reasonValidator,
  attachMaterialBillValidator,
} = require('../validators/jobValidators');

const router = express.Router();

// ==========================================
// 1. BOOKING CREATION & LISTS
// ==========================================

// Create a new booking request (Customer / Employer)
router.post(
  '/',
  authenticateUser,
  authorizeRoles('CUSTOMER', 'EMPLOYER'),
  createJobValidator,
  validateRequest,
  JobController.createJob
);

// Get bookings belonging to authenticated customer
router.get(
  '/customer',
  authenticateUser,
  authorizeRoles('CUSTOMER', 'EMPLOYER'),
  JobController.getCustomerJobs
);

// Get bookings assigned to authenticated worker
router.get(
  '/worker',
  authenticateUser,
  authorizeRoles('WORKER'),
  JobController.getWorkerJobs
);

// Get single booking details (Customer, Worker, Admin)
router.get(
  '/:jobId',
  authenticateUser,
  JobController.getJobById
);

// ==========================================
// 2. CONTROLLED LIFECYCLE TRANSITIONS & MATERIAL BILLING
// ==========================================

// Worker accepts pending job
router.patch(
  '/:jobId/accept',
  authenticateUser,
  authorizeRoles('WORKER'),
  JobController.acceptJob
);

// Worker rejects pending job
router.patch(
  '/:jobId/reject',
  authenticateUser,
  authorizeRoles('WORKER'),
  reasonValidator,
  validateRequest,
  JobController.rejectJob
);

// Worker starts accepted job
router.patch(
  '/:jobId/start',
  authenticateUser,
  authorizeRoles('WORKER'),
  JobController.startJob
);

// Worker attaches material bill & receipt URL
router.patch(
  '/:jobId/material-bill',
  authenticateUser,
  authorizeRoles('WORKER'),
  attachMaterialBillValidator,
  validateRequest,
  JobController.attachMaterialBill
);

// Worker marks work as completed
router.patch(
  '/:jobId/complete',
  authenticateUser,
  authorizeRoles('WORKER'),
  JobController.completeJob
);

// Customer confirms completion & increments worker totalJobs
router.patch(
  '/:jobId/confirm-completion',
  authenticateUser,
  authorizeRoles('CUSTOMER', 'EMPLOYER'),
  JobController.confirmCompletion
);

// Customer or Worker cancels job
router.patch(
  '/:jobId/cancel',
  authenticateUser,
  authorizeRoles('CUSTOMER', 'EMPLOYER', 'WORKER'),
  reasonValidator,
  validateRequest,
  JobController.cancelJob
);

module.exports = router;
