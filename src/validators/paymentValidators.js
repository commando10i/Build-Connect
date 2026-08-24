/**
 * Payment Request Validators
 * Defines validation rules for payment initiation and payment confirmation.
 */

const { body, param, query } = require('express-validator');

/**
 * Validation rules for POST /api/payments
 */
const initiatePaymentValidator = [
  body('jobId')
    .trim()
    .notEmpty()
    .withMessage('Job ID is required')
    .isString()
    .isLength({ min: 1, max: 100 })
    .withMessage('Job ID must be a valid string identifier'),

  body('amount')
    .optional()
    .isFloat({ min: 1 })
    .withMessage('Amount must be a positive number'),

  body('paymentMethod')
    .optional()
    .trim()
    .isIn(['CASH', 'UPI', 'CARD', 'NET_BANKING', 'WALLET'])
    .withMessage('Payment method must be one of: CASH, UPI, CARD, NET_BANKING, WALLET'),
];

/**
 * Validation rules for PATCH /api/payments/:id/confirm
 */
const confirmPaymentValidator = [
  param('id')
    .trim()
    .notEmpty()
    .withMessage('Payment ID parameter is required'),

  body('transactionId')
    .optional()
    .trim()
    .isLength({ min: 5, max: 100 })
    .withMessage('Transaction ID must be between 5 and 100 characters'),
];

module.exports = {
  initiatePaymentValidator,
  confirmPaymentValidator,
};
