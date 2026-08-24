/**
 * Review Routes
 * Defines API endpoints for creating reviews, retrieving customer review history, and listing worker reviews.
 */

const express = require('express');
const ReviewController = require('../controllers/reviewController');
const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const validateRequest = require('../validators/validateRequest');
const { createReviewValidator, getWorkerReviewsValidator } = require('../validators/reviewValidators');

const router = express.Router();

// Create review for a completed job (Customer / Employer)
router.post(
  '/',
  authenticateUser,
  authorizeRoles('CUSTOMER', 'EMPLOYER'),
  createReviewValidator,
  validateRequest,
  ReviewController.createReview
);

// Get reviews submitted by authenticated customer
router.get(
  '/my',
  authenticateUser,
  authorizeRoles('CUSTOMER', 'EMPLOYER'),
  ReviewController.getMyReviews
);

// Get paginated reviews for a worker (Public / Authenticated)
router.get(
  '/worker/:workerId',
  getWorkerReviewsValidator,
  validateRequest,
  ReviewController.getWorkerReviews
);

module.exports = router;
