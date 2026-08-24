/**
 * Dispute Request Validators
 * Defines validation rules for raising and resolving job disputes.
 */

const { body, param, query } = require('express-validator');

/**
 * Validation rules for POST /api/disputes
 */
const createDisputeValidator = [
  body('jobId')
    .trim()
    .notEmpty()
    .withMessage('Job ID is required')
    .isString()
    .isLength({ min: 1, max: 100 })
    .withMessage('Job ID must be a valid string identifier'),

  body('reason')
    .trim()
    .notEmpty()
    .withMessage('Dispute reason is required')
    .isLength({ min: 3, max: 150 })
    .withMessage('Reason must be between 3 and 150 characters'),

  body('description')
    .trim()
    .notEmpty()
    .withMessage('Dispute detailed description is required')
    .isLength({ min: 10, max: 1000 })
    .withMessage('Description must be between 10 and 1000 characters'),
];

/**
 * Validation rules for PATCH /api/admin/disputes/:id/resolve
 */
const resolveDisputeValidator = [
  param('id')
    .trim()
    .notEmpty()
    .withMessage('Dispute ID parameter is required'),

  body('status')
    .trim()
    .notEmpty()
    .withMessage('Status is required')
    .isIn(['UNDER_REVIEW', 'RESOLVED', 'REJECTED'])
    .withMessage('Status must be one of: UNDER_REVIEW, RESOLVED, REJECTED'),

  body('resolution')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Resolution summary cannot exceed 1000 characters'),
];

module.exports = {
  createDisputeValidator,
  resolveDisputeValidator,
};
