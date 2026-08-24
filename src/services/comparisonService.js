/**
 * Comparison Service
 * Retrieves normalized multi-worker comparison data and decision support scores.
 */

const { prisma } = require('../config/database');
const { calculateDistanceKm } = require('../utils/geo');
const ComparisonScoreService = require('./comparisonScoreService');
const AppError = require('../utils/appError');

class ComparisonService {
  /**
   * Compare multiple workers side-by-side with normalized attributes and explainable decision score
   * @param {object} params
   * @param {string[]} params.workerIds - Array of 1 to 5 worker UUIDs
   * @param {number|null} [params.latitude] - Optional customer latitude
   * @param {number|null} [params.longitude] - Optional customer longitude
   */
  static async compareWorkers({ workerIds, latitude, longitude }) {
    if (!workerIds || workerIds.length === 0) {
      throw new AppError('Please provide at least one worker ID to compare', 400);
    }

    const customerLat = latitude !== undefined && latitude !== null ? parseFloat(latitude) : null;
    const customerLon = longitude !== undefined && longitude !== null ? parseFloat(longitude) : null;
    const hasCoordinates = customerLat !== null && customerLon !== null;

    // 1. Deduplicate worker IDs while preserving original order
    const orderedUniqueIds = [...new Set(workerIds)];

    // 2. Fetch all requested workers with services, reviews, and review counts in a single query
    const workers = await prisma.workerProfile.findMany({
      where: {
        id: { in: orderedUniqueIds },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            accountStatus: true,
          },
        },
        services: {
          include: {
            service: true,
          },
        },
        reviewsReceived: {
          take: 3,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            rating: true,
            comment: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            reviewsReceived: true,
          },
        },
      },
    });

    // 3. Validate worker existence and eligibility
    const workerMap = new Map(workers.map((w) => [w.id, w]));

    for (const id of orderedUniqueIds) {
      const worker = workerMap.get(id);

      if (!worker) {
        throw new AppError(`Worker with ID '${id}' not found.`, 404);
      }

      // Enforce trust requirement: only VERIFIED workers can be compared by customers
      if (worker.verificationStatus !== 'VERIFIED') {
        throw new AppError(
          `Worker '${worker.user.name}' (${worker.id}) is not verified and cannot be included in customer comparison.`,
          400
        );
      }
    }

    // 4. Transform and assemble comparison data maintaining requested order
    const comparisonCards = orderedUniqueIds.map((id) => {
      const worker = workerMap.get(id);

      // Distance calculation
      let distanceKm = null;
      if (hasCoordinates && worker.latitude !== null && worker.longitude !== null) {
        distanceKm = calculateDistanceKm(customerLat, customerLon, worker.latitude, worker.longitude);
      }

      const totalReviews = worker._count?.reviewsReceived ?? worker.reviewsReceived.length;
      const hourlyRate = worker.hourlyRate !== null ? Number(worker.hourlyRate) : null;

      // Deterministic Decision Score
      const decisionScore = ComparisonScoreService.calculateScore({
        averageRating: worker.averageRating,
        totalReviews,
        experienceYears: worker.experienceYears,
        hourlyRate,
        totalJobs: worker.totalJobs,
        distanceKm,
        availabilityStatus: worker.availabilityStatus,
      });

      return {
        workerId: worker.id,
        userId: worker.userId,
        name: worker.user.name,
        bio: worker.bio,
        services: worker.services.map((ws) => ws.service.name),
        serviceDetails: worker.services.map((ws) => ({
          id: ws.service.id,
          name: ws.service.name,
          category: ws.service.category,
          customRate: ws.customRate !== null ? Number(ws.customRate) : null,
          experienceMonths: ws.experienceMonths,
        })),
        experienceYears: worker.experienceYears,
        hourlyRate,
        averageRating: worker.averageRating,
        totalReviews,
        totalJobs: worker.totalJobs,
        distanceKm,
        availabilityStatus: worker.availabilityStatus,
        verificationStatus: worker.verificationStatus,
        isVerified: worker.verificationStatus === 'VERIFIED',
        recentReviews: worker.reviewsReceived.map((r) => ({
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
        })),
        decisionSupport: decisionScore,
      };
    });

    return {
      count: comparisonCards.length,
      customerLocation: hasCoordinates ? { latitude: customerLat, longitude: customerLon } : null,
      workers: comparisonCards,
    };
  }
}

module.exports = ComparisonService;
