/**
 * Health Controller
 * Handles HTTP requests for server and database health probes.
 */

const HealthService = require('../services/healthService');
const ApiResponse = require('../utils/apiResponse');

class HealthController {
  /**
   * GET /api/health
   * Simple server health check
   */
  static getHealth(req, res) {
    const healthData = HealthService.getSystemHealth();
    return ApiResponse.success(
      res,
      'BuildConnect backend is running',
      healthData,
      200
    );
  }

  /**
   * GET /api/health/db
   * PostgreSQL database connection health check
   */
  static async getDatabaseHealth(req, res) {
    const dbHealth = await HealthService.getDatabaseHealth();

    if (dbHealth.status === 'CONNECTED') {
      return ApiResponse.success(
        res,
        'PostgreSQL database is connected and responsive',
        dbHealth,
        200
      );
    }

    return ApiResponse.error(
      res,
      'PostgreSQL database is not reachable',
      dbHealth,
      503
    );
  }
}

module.exports = HealthController;
