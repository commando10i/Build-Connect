/**
 * Authentication Routes
 * Maps auth endpoints to validators, middleware, and controllers.
 */

const express = require('express');
const AuthController = require('../controllers/authController');
const { registerValidator, loginValidator } = require('../validators/authValidators');
const validateRequest = require('../validators/validateRequest');
const authenticateUser = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();

// ==========================================
// PUBLIC ROUTES
// ==========================================

// Register a new customer, worker, or employer
router.post('/register', registerValidator, validateRequest, AuthController.register);

// Login and obtain JWT
router.post('/login', loginValidator, validateRequest, AuthController.login);

// Logout (stateless token clearance acknowledgment)
router.post('/logout', AuthController.logout);

// ==========================================
// PROTECTED ROUTES (JWT REQUIRED)
// ==========================================

// Get current authenticated user profile
router.get('/me', authenticateUser, AuthController.getMe);

// General authentication verification probe
router.get('/test', authenticateUser, AuthController.testAuth);

// ==========================================
// ROLE-SPECIFIC PROTECTED TEST ROUTES (RBAC)
// ==========================================

// Customer-only test route
router.get('/test/customer', authenticateUser, authorizeRoles('CUSTOMER'), AuthController.testRole);

// Worker-only test route
router.get('/test/worker', authenticateUser, authorizeRoles('WORKER'), AuthController.testRole);

// Employer-only test route
router.get('/test/employer', authenticateUser, authorizeRoles('EMPLOYER'), AuthController.testRole);

// Admin-only test route
router.get('/test/admin', authenticateUser, authorizeRoles('ADMIN'), AuthController.testRole);

module.exports = router;
