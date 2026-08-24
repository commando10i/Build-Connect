/**
 * Health Check Service
 * Contains business logic for system status and database health checks.
 */

const { prisma } = require('../config/database');
const env = require('../config/env');

class HealthService {
  /**
   * Get basic backend server status
   */
  static getSystemHealth() {
    return {
      status: 'UP',
      service: 'buildconnect-backend',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Probe PostgreSQL database connection via Prisma
   */
  static async getDatabaseHealth() {
    const startTime = Date.now();
    try {
      // Execute raw query to probe PostgreSQL connection
      await prisma.$queryRaw`SELECT 1 as connected;`;
      const responseTimeMs = Date.now() - startTime;

      return {
        database: 'PostgreSQL',
        status: 'CONNECTED',
        responseTimeMs,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        database: 'PostgreSQL',
        status: 'DISCONNECTED',
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }
}

module.exports = HealthService;
