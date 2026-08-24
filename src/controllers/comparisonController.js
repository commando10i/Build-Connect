/**
 * Worker Comparison Controller
 * Handles HTTP requests for multi-worker comparison and decision support.
 */

const ComparisonService = require('../services/comparisonService');
const ApiResponse = require('../utils/apiResponse');

class ComparisonController {
  /**
   * GET /api/workers/compare
   * Compare up to 5 workers side-by-side
   */
  static async compare(req, res, next) {
    try {
      const workerIds =
        req.parsedWorkerIds ||
        (req.query.ids ? req.query.ids.split(',').map((id) => id.trim()).filter(Boolean) : []);

      const { latitude, longitude } = req.query;

      const result = await ComparisonService.compareWorkers({
        workerIds,
        latitude,
        longitude,
      });

      return ApiResponse.success(res, 'Workers compared successfully', result, 200);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = ComparisonController;
