/**
 * Dispute Routes
 * Defines API endpoints for user dispute filings and user dispute retrieval.
 */

const express = require('express');
const DisputeController = require('../controllers/disputeController');
const authenticateUser = require('../middleware/authMiddleware');
const validateRequest = require('../validators/validateRequest');
const { createDisputeValidator } = require('../validators/disputeValidators');

const router = express.Router();

// Require authentication for all dispute routes
router.use(authenticateUser);

// Raise a dispute for a job
router.post(
  '/',
  createDisputeValidator,
  validateRequest,
  DisputeController.createDispute
);

// Get user's raised or assigned disputes
router.get('/my', DisputeController.getMyDisputes);

module.exports = router;
