/**
 * Worker Comparison Request Validators
 * Defines validation rules for worker comparison query parameters.
 */

const { query } = require('express-validator');

// Maximum allowed workers to compare simultaneously
const MAX_COMPARISON_WORKERS = 5;

/**
 * Validation rules for GET /api/workers/compare
 */
const comparisonQueryValidator = [
  query('ids')
    .trim()
    .notEmpty()
    .withMessage('Worker IDs are required (e.g. ?ids=workerId1,workerId2)')
    .custom((value, { req }) => {
      const rawIds = value.split(',').map((id) => id.trim()).filter(Boolean);
      const uniqueIds = [...new Set(rawIds)];

      if (uniqueIds.length === 0) {
        throw new Error('Please provide at least one valid worker ID to compare');
      }

      if (uniqueIds.length > MAX_COMPARISON_WORKERS) {
        throw new Error(`You can compare a maximum of ${MAX_COMPARISON_WORKERS} workers at a time`);
      }

      // Attach parsed IDs array to request object for controller/service convenience
      req.parsedWorkerIds = uniqueIds;
      return true;
    }),

  query('latitude')
    .optional()
    .isFloat({ min: -90, max: 90 })
    .withMessage('Latitude must be a valid number between -90 and 90')
    .custom((val, { req }) => {
      if (val !== undefined && req.query.longitude === undefined) {
        throw new Error('Longitude is required when latitude is provided');
      }
      return true;
    }),

  query('longitude')
    .optional()
    .isFloat({ min: -180, max: 180 })
    .withMessage('Longitude must be a valid number between -180 and 180')
    .custom((val, { req }) => {
      if (val !== undefined && req.query.latitude === undefined) {
        throw new Error('Latitude is required when longitude is provided');
      }
      return true;
    }),
];

module.exports = {
  comparisonQueryValidator,
  MAX_COMPARISON_WORKERS,
};
