/**
 * Review Request Validators
 * Defines validation rules for creating customer reviews and querying review lists.
 */

const { body, param, query } = require('express-validator');

/**
 * Validation rules for POST /api/reviews
 */
const createReviewValidator = [
  body('jobId')
    .trim()
    .notEmpty()
    .withMessage('Job ID is required')
    .isString()
    .isLength({ min: 1, max: 100 })
    .withMessage('Job ID must be a valid string identifier'),

  body('rating')
    .exists({ checkNull: true })
    .withMessage('Rating is required')
    .custom((value) => {
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        throw new Error('Rating must be an integer between 1 and 5');
      }
      if (value < 1 || value > 5) {
        throw new Error('Rating must be an integer between 1 and 5');
      }
      return true;
    }),

  body('comment')
    .optional({ nullable: true })
    .trim()
    .custom((value) => {
      if (value !== undefined && value !== null && value.length === 0) {
        throw new Error('Comment cannot be whitespace only');
      }
      if (value && value.length > 1000) {
        throw new Error('Comment cannot exceed 1000 characters');
      }
      return true;
    }),
];

/**
 * Validation rules for GET /api/reviews/worker/:workerId and /api/workers/:workerId/reviews
 */
const getWorkerReviewsValidator = [
  param('workerId')
    .trim()
    .notEmpty()
    .withMessage('Worker ID parameter is required')
    .isString()
    .isLength({ min: 1, max: 100 })
    .withMessage('Worker ID must be a valid string identifier'),

  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer starting from 1')
    .toInt(),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('Limit must be an integer between 1 and 50')
    .toInt(),
];

module.exports = {
  createReviewValidator,
  getWorkerReviewsValidator,
};
