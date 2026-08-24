/**
 * Payment Routes
 * Defines API endpoints for payment initiation, confirmation, job payment retrieval, and user transaction history.
 */

const express = require('express');
const PaymentController = require('../controllers/paymentController');
const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const validateRequest = require('../validators/validateRequest');
const { initiatePaymentValidator, confirmPaymentValidator } = require('../validators/paymentValidators');

const router = express.Router();

// Require authentication for all payment endpoints
router.use(authenticateUser);

// Initiate payment for a completed job (Customer / Employer)
router.post(
  '/',
  authorizeRoles('CUSTOMER', 'EMPLOYER'),
  initiatePaymentValidator,
  validateRequest,
  PaymentController.initiatePayment
);

// Confirm payment status (Customer / Employer)
router.patch(
  '/:id/confirm',
  authorizeRoles('CUSTOMER', 'EMPLOYER'),
  confirmPaymentValidator,
  validateRequest,
  PaymentController.confirmPayment
);

// Get user payment history
router.get('/my', PaymentController.getMyPayments);

// Get payment record for a specific job
router.get('/job/:jobId', PaymentController.getJobPayment);

module.exports = router;
