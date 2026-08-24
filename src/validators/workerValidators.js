/**
 * Worker Request Validators
 * Defines validation rules for worker profile, services, availability, and documents.
 */

const { body, param } = require('express-validator');

const ALLOWED_AVAILABILITY_STATUSES = ['AVAILABLE', 'BUSY', 'OFFLINE'];
const ALLOWED_DOCUMENT_TYPES = [
  'AADHAAR',
  'PAN',
  'DRIVING_LICENSE',
  'TRADE_CERTIFICATE',
  'IDENTITY',
  'SKILL_CERTIFICATE',
  'EXPERIENCE_CERTIFICATE',
  'BUSINESS_DOCUMENT',
  'OTHER',
];

/**
 * Validation rules for creating a worker profile
 */
const createProfileValidator = [
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Bio cannot exceed 1000 characters'),

  body('experienceYears')
    .optional()
    .isInt({ min: 0, max: 70 })
    .withMessage('Experience years must be a non-negative integer (0 to 70)'),

  body('hourlyRate')
    .optional()
    .isFloat({ min: 1, max: 100000 })
    .withMessage('Hourly rate must be a positive number'),

  body('latitude')
    .optional()
    .isFloat({ min: -90, max: 90 })
    .withMessage('Latitude must be a valid float between -90 and 90'),

  body('longitude')
    .optional()
    .isFloat({ min: -180, max: 180 })
    .withMessage('Longitude must be a valid float between -180 and 180'),
];

/**
 * Validation rules for updating a worker profile
 */
const updateProfileValidator = [
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Bio cannot exceed 1000 characters'),

  body('experienceYears')
    .optional()
    .isInt({ min: 0, max: 70 })
    .withMessage('Experience years must be a non-negative integer (0 to 70)'),

  body('hourlyRate')
    .optional()
    .isFloat({ min: 1, max: 100000 })
    .withMessage('Hourly rate must be a positive number'),

  body('latitude')
    .optional()
    .isFloat({ min: -90, max: 90 })
    .withMessage('Latitude must be a valid float between -90 and 90'),

  body('longitude')
    .optional()
    .isFloat({ min: -180, max: 180 })
    .withMessage('Longitude must be a valid float between -180 and 180'),

  body('availabilityStatus')
    .optional()
    .trim()
    .custom((value) => {
      const upper = value.toUpperCase();
      if (!ALLOWED_AVAILABILITY_STATUSES.includes(upper)) {
        throw new Error(`Availability status must be one of: ${ALLOWED_AVAILABILITY_STATUSES.join(', ')}`);
      }
      return true;
    }),
];

/**
 * Validation rules for associating a service
 */
const addServiceValidator = [
  body('serviceId')
    .trim()
    .notEmpty()
    .withMessage('serviceId is required'),

  body('customRate')
    .optional()
    .isFloat({ min: 1, max: 100000 })
    .withMessage('Custom rate must be a positive number'),

  body('experienceMonths')
    .optional()
    .isInt({ min: 0, max: 1000 })
    .withMessage('Experience months must be a non-negative integer'),
];

/**
 * Validation rules for worker availability schedule
 */
const availabilityValidator = [
  body('dayOfWeek')
    .notEmpty()
    .withMessage('dayOfWeek is required (0: Sunday, 1: Monday, ..., 6: Saturday)')
    .isInt({ min: 0, max: 6 })
    .withMessage('dayOfWeek must be an integer between 0 and 6'),

  body('startTime')
    .trim()
    .notEmpty()
    .withMessage('startTime is required (format HH:MM)')
    .matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
    .withMessage('startTime must be in 24-hour format HH:MM (e.g. 09:00)'),

  body('endTime')
    .trim()
    .notEmpty()
    .withMessage('endTime is required (format HH:MM)')
    .matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
    .withMessage('endTime must be in 24-hour format HH:MM (e.g. 18:00)')
    .custom((endTime, { req }) => {
      if (req.body.startTime && endTime <= req.body.startTime) {
        throw new Error('endTime must be strictly greater than startTime');
      }
      return true;
    }),

  body('isAvailable')
    .optional()
    .isBoolean()
    .withMessage('isAvailable must be a boolean value'),
];

/**
 * Validation rules for document submission
 */
const documentValidator = [
  body('documentType')
    .trim()
    .notEmpty()
    .withMessage('documentType is required')
    .custom((value) => {
      const upper = value.toUpperCase();
      if (!ALLOWED_DOCUMENT_TYPES.includes(upper)) {
        throw new Error(`documentType must be one of: ${ALLOWED_DOCUMENT_TYPES.join(', ')}`);
      }
      return true;
    }),

  body('documentUrl')
    .trim()
    .notEmpty()
    .withMessage('documentUrl is required')
    .isLength({ min: 3, max: 2048 })
    .withMessage('documentUrl must be a valid resource path or URL string'),
];

module.exports = {
  createProfileValidator,
  updateProfileValidator,
  addServiceValidator,
  availabilityValidator,
  documentValidator,
  ALLOWED_AVAILABILITY_STATUSES,
  ALLOWED_DOCUMENT_TYPES,
};
