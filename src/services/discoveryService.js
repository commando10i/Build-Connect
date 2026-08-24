/**
 * Discovery Service
 * Implements deterministic hyper-local worker search using Haversine geographic filtering.
 */

const { prisma } = require('../config/database');
const { calculateDistanceKm } = require('../utils/geo');
const AppError = require('../utils/appError');

class DiscoveryService {
  /**
   * Discover verified and available local workers within a geographic radius
   * @param {object} params
   * @param {string} params.serviceQuery - Service name or slug requested by customer
   * @param {number} params.latitude - Customer latitude
   * @param {number} params.longitude - Customer longitude
   * @param {number} [params.radius=10.0] - Search radius in km (max 50)
   * @param {boolean} [params.includeUnavailable=false] - Whether to include BUSY/OFFLINE workers
   * @param {number} [params.page=1] - Pagination page
   * @param {number} [params.limit=10] - Pagination limit
   */
  static async discoverWorkers({
    serviceQuery,
    latitude,
    longitude,
    radius = 10.0,
    includeUnavailable = false,
    page = 1,
    limit = 10,
  }) {
    const customerLat = parseFloat(latitude);
    const customerLon = parseFloat(longitude);
    const searchRadius = parseFloat(radius);
    const currentPage = parseInt(page, 10) || 1;
    const currentLimit = parseInt(limit, 10) || 10;
    const cleanQuery = serviceQuery.trim();

    // 1. Resolve requested service from database
    const normalizedSlug = cleanQuery.toLowerCase().replace(/\s+/g, '-');
    const service = await prisma.service.findFirst({
      where: {
        OR: [
          { slug: { equals: normalizedSlug, mode: 'insensitive' } },
          { name: { equals: cleanQuery, mode: 'insensitive' } },
          { id: cleanQuery },
        ],
        isActive: true,
      },
    });

    if (!service) {
      throw new AppError(`Requested service '${cleanQuery}' not found in catalog.`, 404);
    }

    // 2. Query candidates from database with verification & availability filters
    const availabilityFilter = includeUnavailable
      ? undefined
      : 'AVAILABLE';

    // Calculate spatial bounding box (approx 1 degree lat = 111 km)
    const latDelta = searchRadius / 111.0;
    const lngDelta = searchRadius / (111.0 * Math.cos((customerLat * Math.PI) / 180));

    const minLat = customerLat - latDelta;
    const maxLat = customerLat + latDelta;
    const minLng = customerLon - lngDelta;
    const maxLng = customerLon + lngDelta;

    const candidates = await prisma.workerProfile.findMany({
      where: {
        verificationStatus: 'VERIFIED', // Strict trust model: only verified workers
        availabilityStatus: availabilityFilter,
        latitude: { gte: minLat, lte: maxLat },
        longitude: { gte: minLng, lte: maxLng },
        services: {
          some: {
            serviceId: service.id,
          },
        },
        user: {
          accountStatus: 'ACTIVE',
        },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        services: {
          where: {
            serviceId: service.id,
          },
          include: {
            service: true,
          },
        },
      },
    });

    // 3. Compute Haversine distance for each candidate and apply radius filter
    const workersWithDistance = [];

    for (const worker of candidates) {
      // Safely skip workers with missing or invalid coordinates
      if (worker.latitude === null || worker.longitude === null) continue;

      const distanceKm = calculateDistanceKm(
        customerLat,
        customerLon,
        worker.latitude,
        worker.longitude
      );

      if (distanceKm !== null && distanceKm <= searchRadius) {
        // Determine service-specific custom rate or default profile hourly rate
        const workerServiceRecord = worker.services[0];
        const effectiveRate = workerServiceRecord?.customRate ?? worker.hourlyRate;
        const experienceMonths = workerServiceRecord?.experienceMonths ?? null;

        workersWithDistance.push({
          id: worker.id,
          workerId: worker.id,
          userId: worker.userId,
          name: worker.user.name,
          service: service.name,
          serviceCategory: service.category,
          distanceKm,
          bio: worker.bio,
          experienceYears: worker.experienceYears,
          serviceExperienceMonths: experienceMonths,
          hourlyRate: effectiveRate !== null ? Number(effectiveRate) : null,
          averageRating: worker.averageRating,
          totalJobs: worker.totalJobs,
          totalReviews: worker.totalReviews || 0,
          availabilityStatus: worker.availabilityStatus,
          verificationStatus: worker.verificationStatus,
          latitude: worker.latitude,
          longitude: worker.longitude,
        });
      }
    }

    // 4. Sort deterministic results by distance ascending (closest first)
    workersWithDistance.sort((a, b) => a.distanceKm - b.distanceKm);

    // 5. Apply pagination
    const totalFound = workersWithDistance.length;
    const startIndex = (currentPage - 1) * currentLimit;
    const paginatedWorkers = workersWithDistance.slice(startIndex, startIndex + currentLimit);
    const totalPages = Math.ceil(totalFound / currentLimit) || 1;

    return {
      search: {
        service: service.name,
        serviceId: service.id,
        latitude: customerLat,
        longitude: customerLon,
        radius: searchRadius,
        includeUnavailable: Boolean(includeUnavailable),
      },
      pagination: {
        page: currentPage,
        limit: currentLimit,
        totalFound,
        totalPages,
      },
      count: paginatedWorkers.length,
      workers: paginatedWorkers,
    };
  }
}

module.exports = DiscoveryService;
