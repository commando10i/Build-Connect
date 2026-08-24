/**
 * Review Service
 * Handles review creation, eligibility validation, worker reputation updates via atomic transactions,
 * and paginated review list queries.
 */

const { prisma } = require('../config/database');
const AppError = require('../utils/appError');

class ReviewService {
  /**
   * Submit a new customer review for a completed job
   * @param {object} params
   * @param {string} params.customerId - Authenticated customer UUID (derived from JWT)
   * @param {string} params.jobId - Booking UUID to review
   * @param {number} params.rating - Rating score (integer 1-5)
   * @param {string|null} [params.comment] - Optional customer feedback
   */
  static async createReview({ customerId, jobId, rating, comment }) {
    // 1. Retrieve job with existing review check
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        review: true,
        worker: true,
      },
    });

    if (!job) {
      throw new AppError(`Job with ID '${jobId}' not found.`, 404);
    }

    // 2. Ownership check: Only the customer who booked the job can review it
    if (job.customerId !== customerId) {
      throw new AppError('You can only submit reviews for your own completed jobs.', 403);
    }

    // 3. Status requirement: ONLY COMPLETED jobs can be reviewed
    if (job.status !== 'COMPLETED') {
      throw new AppError(
        `Reviews can only be submitted for completed jobs. Current job status is '${job.status}'.`,
        400
      );
    }

    // 4. Worker assignment check
    if (!job.workerId || !job.worker) {
      throw new AppError('Cannot review a job without an assigned worker.', 400);
    }

    // 5. One review per job check (Application level check)
    if (job.review) {
      throw new AppError('A review has already been submitted for this job.', 400);
    }

    const cleanComment = comment && typeof comment === 'string' && comment.trim().length > 0 ? comment.trim() : null;

    try {
      // 6. Execute Atomic Prisma Transaction for Review creation + Reputation update
      const [review] = await prisma.$transaction(async (tx) => {
        // Step A: Create Review record
        const newReview = await tx.review.create({
          data: {
            jobId: job.id,
            customerId: customerId,
            workerId: job.workerId,
            rating: rating,
            comment: cleanComment,
          },
          include: {
            customer: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        });

        // Step B: Aggregate rating & review count for worker
        const agg = await tx.review.aggregate({
          where: { workerId: job.workerId },
          _avg: { rating: true },
          _count: { rating: true },
        });

        const rawAvg = agg._avg.rating !== null ? agg._avg.rating : 0.0;
        const totalCount = agg._count.rating !== null ? agg._count.rating : 0;

        // Round average rating to 1 decimal place (e.g. 4.6)
        const roundedAvg = Math.round(rawAvg * 10) / 10;

        // Step C: Update stored WorkerProfile reputation fields
        await tx.workerProfile.update({
          where: { id: job.workerId },
          data: {
            averageRating: roundedAvg,
            totalReviews: totalCount,
          },
        });

        return [newReview, roundedAvg, totalCount];
      });

      // Retrieve updated worker reputation
      const updatedWorker = await prisma.workerProfile.findUnique({
        where: { id: job.workerId },
        select: {
          averageRating: true,
          totalReviews: true,
          totalJobs: true,
        },
      });

      return {
        review: {
          id: review.id,
          jobId: review.jobId,
          customerId: review.customerId,
          customerName: review.customer ? review.customer.name : 'Anonymous',
          workerId: review.workerId,
          rating: review.rating,
          comment: review.comment,
          createdAt: review.createdAt,
        },
        workerReputation: {
          averageRating: updatedWorker ? updatedWorker.averageRating : 0.0,
          totalReviews: updatedWorker ? updatedWorker.totalReviews : 0,
          completedJobs: updatedWorker ? updatedWorker.totalJobs : 0,
        },
      };
    } catch (error) {
      // Catch Prisma P2002 Unique Constraint Violation (race condition handling)
      if (error.code === 'P2002' && error.meta?.target?.includes('jobId')) {
        throw new AppError('A review has already been submitted for this job.', 400);
      }
      throw error;
    }
  }

  /**
   * Get public paginated reviews for a specific worker
   * @param {object} params
   * @param {string} params.workerId - Worker profile UUID
   * @param {number} [params.page=1] - Pagination page
   * @param {number} [params.limit=10] - Pagination limit
   */
  static async getWorkerReviews({ workerId, page = 1, limit = 10 }) {
    const currentPage = parseInt(page, 10) || 1;
    const currentLimit = parseInt(limit, 10) || 10;
    const skip = (currentPage - 1) * currentLimit;

    // Verify worker profile exists
    const worker = await prisma.workerProfile.findUnique({
      where: { id: workerId },
      include: {
        user: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!worker) {
      throw new AppError(`Worker with ID '${workerId}' not found.`, 404);
    }

    const [reviews, totalCount] = await Promise.all([
      prisma.review.findMany({
        where: { workerId },
        skip,
        take: currentLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          customer: {
            select: {
              id: true,
              name: true,
            },
          },
          job: {
            select: {
              id: true,
              service: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      }),
      prisma.review.count({ where: { workerId } }),
    ]);

    const totalPages = Math.ceil(totalCount / currentLimit) || 1;

    const formattedReviews = reviews.map((r) => ({
      id: r.id,
      jobId: r.jobId,
      customerName: r.customer ? r.customer.name : 'Customer',
      serviceName: r.job?.service?.name || null,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
    }));

    return {
      reviews: formattedReviews,
      pagination: {
        totalItems: totalCount,
        currentPage,
        pageSize: currentLimit,
        totalPages,
      },
      workerReputation: {
        workerId: worker.id,
        workerName: worker.user ? worker.user.name : 'Worker',
        averageRating: worker.averageRating,
        totalReviews: worker.totalReviews,
        completedJobs: worker.totalJobs,
      },
    };
  }

  /**
   * Get reviews submitted by authenticated customer
   * @param {object} params
   * @param {string} params.customerId - Authenticated customer UUID
   * @param {number} [params.page=1]
   * @param {number} [params.limit=10]
   */
  static async getCustomerReviews({ customerId, page = 1, limit = 10 }) {
    const currentPage = parseInt(page, 10) || 1;
    const currentLimit = parseInt(limit, 10) || 10;
    const skip = (currentPage - 1) * currentLimit;

    const [reviews, totalCount] = await Promise.all([
      prisma.review.findMany({
        where: { customerId },
        skip,
        take: currentLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          worker: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          job: {
            select: {
              id: true,
              service: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      }),
      prisma.review.count({ where: { customerId } }),
    ]);

    const totalPages = Math.ceil(totalCount / currentLimit) || 1;

    const formattedReviews = reviews.map((r) => ({
      id: r.id,
      jobId: r.jobId,
      workerId: r.workerId,
      workerName: r.worker?.user?.name || 'Worker',
      serviceName: r.job?.service?.name || null,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
    }));

    return {
      reviews: formattedReviews,
      pagination: {
        totalItems: totalCount,
        currentPage,
        pageSize: currentLimit,
        totalPages,
      },
    };
  }
}

module.exports = ReviewService;
