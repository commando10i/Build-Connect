/**
 * Discovery Controller
 * Handles HTTP requests for hyper-local worker discovery.
 */

const DiscoveryService = require('../services/discoveryService');
const ApiResponse = require('../utils/apiResponse');

class DiscoveryController {
  /**
   * GET /api/workers/discover
   * Discover verified and available local workers within a geographic radius
   */
  static async discover(req, res, next) {
    try {
      const {
        service,
        latitude,
        longitude,
        radius,
        includeUnavailable,
        page,
        limit,
      } = req.query;

      const result = await DiscoveryService.discoverWorkers({
        serviceQuery: service,
        latitude,
        longitude,
        radius,
        includeUnavailable: includeUnavailable === 'true' || includeUnavailable === true,
        page,
        limit,
      });

      const message =
        result.count > 0
          ? 'Workers discovered successfully'
          : 'No verified workers found within the requested area';

      return ApiResponse.success(res, message, result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = DiscoveryController;
