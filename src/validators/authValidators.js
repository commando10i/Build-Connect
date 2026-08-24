/**
 * Authentication Request Validators
 * Defines validation rules using express-validator for register and login endpoints.
 */

const { body } = require('express-validator');

// Allowed roles for public registration
const ALLOWED_REGISTRATION_ROLES = ['CUSTOMER', 'WORKER', 'EMPLOYER'];

/**
 * Validation rules for user registration
 */
const registerValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('phone')
    .trim()
    .notEmpty()
    .withMessage('Phone number is required')
    .matches(/^[0-9+ -]{10,15}$/)
    .withMessage('Please provide a valid phone number (10 to 15 digits)'),

  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number'),

  body('role')
    .trim()
    .notEmpty()
    .withMessage('Role is required')
    .custom((value) => {
      const upperRole = value.toUpperCase();
      if (upperRole === 'ADMIN') {
        throw new Error('Public registration as ADMIN is not allowed');
      }
      if (!ALLOWED_REGISTRATION_ROLES.includes(upperRole)) {
        throw new Error(`Role must be one of: ${ALLOWED_REGISTRATION_ROLES.join(', ')}`);
      }
      return true;
    }),
];

/**
 * Validation rules for user login
 */
const loginValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required'),
];

module.exports = {
  registerValidator,
  loginValidator,
  ALLOWED_REGISTRATION_ROLES,
};
