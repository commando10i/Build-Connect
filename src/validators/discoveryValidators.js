/**
 * Discovery Request Validators
 * Defines validation rules for hyper-local worker discovery query parameters.
 */

const { query } = require('express-validator');

/**
 * Validation rules for GET /api/workers/discover
 */
const discoveryQueryValidator = [
  query('service')
    .trim()
    .notEmpty()
    .withMessage('Service name or slug is required (e.g. ?service=electrician)')
    .isLength({ min: 2, max: 100 })
    .withMessage('Service query must be between 2 and 100 characters'),

  query('latitude')
    .notEmpty()
    .withMessage('Latitude is required (e.g. ?latitude=28.67)')
    .isFloat({ min: -90, max: 90 })
    .withMessage('Latitude must be a valid number between -90 and 90'),

  query('longitude')
    .notEmpty()
    .withMessage('Longitude is required (e.g. ?longitude=77.43)')
    .isFloat({ min: -180, max: 180 })
    .withMessage('Longitude must be a valid number between -180 and 180'),

  query('radius')
    .optional()
    .isFloat({ min: 0.1, max: 50.0 })
    .withMessage('Radius must be a positive number up to 50 km'),

  query('includeUnavailable')
    .optional()
    .isBoolean()
    .withMessage('includeUnavailable must be a boolean (true or false)'),

  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer starting from 1'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('Limit must be an integer between 1 and 50'),
];

module.exports = {
  discoveryQueryValidator,
};
