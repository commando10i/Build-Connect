/**
 * Job Request Validators
 * Defines validation rules for job creation, booking scheduling, material provisioning, and state transitions.
 */

const { body, query } = require('express-validator');

/**
 * Validation rules for POST /api/jobs
 */
const createJobValidator = [
  body('workerId')
    .trim()
    .notEmpty()
    .withMessage('Worker ID is required')
    .isString()
    .isLength({ min: 1, max: 100 })
    .withMessage('Worker ID must be a valid string identifier'),

  body('serviceId')
    .trim()
    .notEmpty()
    .withMessage('Service ID is required')
    .isString()
    .isLength({ min: 1, max: 100 })
    .withMessage('Service ID must be a valid string identifier'),

  body('description')
    .trim()
    .notEmpty()
    .withMessage('Job description is required')
    .isLength({ min: 10, max: 1000 })
    .withMessage('Job description must be between 10 and 1000 characters'),

  body('scheduledDate')
    .trim()
    .notEmpty()
    .withMessage('Scheduled date is required (YYYY-MM-DD)')
    .isISO8601()
    .withMessage('Scheduled date must be a valid ISO 8601 date string')
    .custom((value) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const sched = new Date(value);
      if (sched < today) {
        throw new Error('Scheduled date cannot be in the past');
      }
      return true;
    }),

  body('scheduledTime')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Scheduled time must be between 2 and 50 characters (e.g. "10:00 - 12:00")'),

  body('address')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Address cannot exceed 500 characters'),

  body('latitude')
    .optional()
    .isFloat({ min: -90, max: 90 })
    .withMessage('Latitude must be between -90 and 90'),

  body('longitude')
    .optional()
    .isFloat({ min: -180, max: 180 })
    .withMessage('Longitude must be between -180 and 180'),

  body('estimatedPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Estimated price must be a non-negative number'),

  body('requiresMaterials')
    .optional()
    .isBoolean()
    .withMessage('requiresMaterials must be a boolean value'),

  body('materialNotes')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Material notes cannot exceed 1000 characters'),
];

/**
 * Validation rules for status transition reasons (rejection / cancellation)
 */
const reasonValidator = [
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Reason cannot exceed 500 characters'),
];

/**
 * Validation rules for PATCH /api/jobs/:id/material-bill
 */
const attachMaterialBillValidator = [
  body('materialCost')
    .notEmpty()
    .withMessage('Material cost is required')
    .isFloat({ min: 0 })
    .withMessage('Material cost must be a non-negative number'),

  body('materialBillUrl')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Material bill URL cannot exceed 1000 characters'),

  body('materialBillNotes')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Material bill notes cannot exceed 1000 characters'),
];

module.exports = {
  createJobValidator,
  reasonValidator,
  attachMaterialBillValidator,
};
