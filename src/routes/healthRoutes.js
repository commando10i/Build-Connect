/**
 * Health Routes
 * Defines endpoints for system health verification.
 */

const express = require('express');
const HealthController = require('../controllers/healthController');

const router = express.Router();

// GET /api/health - Server health check
router.get('/', HealthController.getHealth);

// GET /api/health/db - Database health check
router.get('/db', HealthController.getDatabaseHealth);

module.exports = router;
