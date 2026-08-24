/**
 * Admin Verification Request Validators
 * Defines validation rules for admin approval and rejection workflows.
 */

const { body, param } = require('express-validator');

/**
 * Validation rules for rejecting a worker
 */
const rejectWorkerValidator = [
  param('workerId')
    .trim()
    .notEmpty()
    .withMessage('workerId is required in URL parameter'),

  body('reason')
    .trim()
    .notEmpty()
    .withMessage('Rejection reason is required')
    .isLength({ min: 5, max: 1000 })
    .withMessage('Rejection reason must be between 5 and 1000 characters'),
];

/**
 * Validation rules for worker ID parameter
 */
const workerIdParamValidator = [
  param('workerId')
    .trim()
    .notEmpty()
    .withMessage('workerId is required in URL parameter'),
];

module.exports = {
  rejectWorkerValidator,
  workerIdParamValidator,
};
