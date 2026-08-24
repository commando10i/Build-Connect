/**
 * Job Service
 * Implements core booking creation, ownership isolation, schedule conflict checking, and status lifecycle state machine.
 */

const { prisma } = require('../config/database');
const NotificationService = require('./notificationService');
const AppError = require('../utils/appError');

class JobService {
  /**
   * Create a new booking/job request
   */
  static async createJob({
    customerUserId,
    workerId,
    serviceId,
    description,
    scheduledDate,
    scheduledTime,
    address,
    latitude,
    longitude,
    estimatedPrice,
    requiresMaterials = false,
    materialNotes = null,
  }) {
    // 1. Verify Worker Profile exists
    const worker = await prisma.workerProfile.findFirst({
      where: {
        OR: [{ id: workerId }, { userId: workerId }],
      },
      include: {
        user: true,
        services: true,
      },
    });

    if (!worker) {
      throw new AppError('Worker profile not found.', 404);
    }

    // Enforce Trust Filter: Worker MUST be VERIFIED
    if (worker.verificationStatus !== 'VERIFIED') {
      throw new AppError('Worker is not verified and cannot accept customer bookings.', 400);
    }

    // Enforce Worker Account Status: MUST be ACTIVE
    if (worker.user.accountStatus !== 'ACTIVE') {
      throw new AppError('Worker account is inactive and cannot accept bookings.', 400);
    }

    // 2. Verify Service exists
    const service = await prisma.service.findUnique({
      where: { id: serviceId },
    });

    if (!service) {
      throw new AppError('Requested service not found in catalog.', 404);
    }

    // 3. Verify Worker provides the requested Service
    const workerServiceLink = await prisma.workerService.findUnique({
      where: {
        workerId_serviceId: {
          workerId: worker.id,
          serviceId: service.id,
        },
      },
    });

    if (!workerServiceLink) {
      throw new AppError(`Worker does not provide the '${service.name}' service.`, 400);
    }

    // 4. Determine rate
    const finalEstimatedPrice =
      estimatedPrice !== undefined && estimatedPrice !== null
        ? parseFloat(estimatedPrice)
        : workerServiceLink.customRate !== null
        ? parseFloat(workerServiceLink.customRate)
        : worker.hourlyRate !== null
        ? parseFloat(worker.hourlyRate)
        : null;

    // 5. Double-Booking Prevention / Schedule Conflict Check
    const schedDateObj = new Date(scheduledDate);
    if (scheduledTime) {
      const existingConflict = await prisma.job.findFirst({
        where: {
          workerId: worker.id,
          scheduledDate: schedDateObj,
          scheduledTime,
          status: {
            in: ['REQUESTED', 'ACCEPTED', 'IN_PROGRESS', 'WORK_COMPLETED'],
          },
        },
      });

      if (existingConflict) {
        throw new AppError('Worker already has a booking conflict for the requested date and time slot.', 409);
      }
    }

    // 6. Create Job (Initial status ALWAYS forced to REQUESTED)
    const job = await prisma.job.create({
      data: {
        customerId: customerUserId,
        workerId: worker.id,
        serviceId: service.id,
        description,
        address,
        latitude: latitude !== undefined && latitude !== null ? parseFloat(latitude) : null,
        longitude: longitude !== undefined && longitude !== null ? parseFloat(longitude) : null,
        scheduledDate: schedDateObj,
        scheduledTime: scheduledTime || null,
        estimatedPrice: finalEstimatedPrice,
        requiresMaterials: Boolean(requiresMaterials),
        materialNotes: materialNotes ? String(materialNotes).trim() : null,
        status: 'REQUESTED',
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        worker: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
              },
            },
          },
        },
        service: true,
      },
    });

    // Emit notification to worker
    await NotificationService.createNotification({
      userId: worker.userId,
      type: 'JOB_UPDATE',
      title: 'New Booking Request',
      message: `You have received a new booking request for ${service.name}.`,
    });

    return job;
  }

  /**
   * Get all bookings belonging to the authenticated customer
   */
  static async getCustomerJobs(customerUserId, statusFilter) {
    const jobs = await prisma.job.findMany({
      where: {
        customerId: customerUserId,
        status: statusFilter ? statusFilter.toUpperCase() : undefined,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        worker: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
              },
            },
          },
        },
        service: true,
        review: true,
      },
    });

    return jobs;
  }

  /**
   * Get all bookings assigned to the authenticated worker
   */
  static async getWorkerJobs(workerUserId, statusFilter) {
    const workerProfile = await prisma.workerProfile.findUnique({
      where: { userId: workerUserId },
    });

    if (!workerProfile) {
      throw new AppError('Worker profile not found.', 404);
    }

    const jobs = await prisma.job.findMany({
      where: {
        workerId: workerProfile.id,
        status: statusFilter ? statusFilter.toUpperCase() : undefined,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        service: true,
        review: true,
      },
    });

    return jobs;
  }

  /**
   * Get details for a single job with strict ownership access control
   */
  static async getJobById(jobId, requestingUser) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        worker: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        service: true,
        review: true,
      },
    });

    if (!job) {
      throw new AppError('Job not found.', 404);
    }

    // Ownership Security Check
    const isCustomer = job.customerId === requestingUser.id;
    const isWorker = job.worker?.userId === requestingUser.id;
    const isAdmin = requestingUser.role === 'ADMIN';

    if (!isCustomer && !isWorker && !isAdmin) {
      throw new AppError('You are not authorized to view this job.', 403);
    }

    return job;
  }

  /**
   * Worker accepts a requested job
   */
  static async acceptJob(jobId, workerUserId) {
    const job = await this._getJobForWorkerAction(jobId, workerUserId);

    if (job.status !== 'REQUESTED') {
      throw new AppError(`Cannot accept job with status '${job.status}'. Job must be in REQUESTED state.`, 400);
    }

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
      include: { customer: true, worker: true, service: true },
    });

    return updatedJob;
  }

  /**
   * Worker rejects a requested job
   */
  static async rejectJob(jobId, workerUserId, reason) {
    const job = await this._getJobForWorkerAction(jobId, workerUserId);

    if (job.status !== 'REQUESTED') {
      throw new AppError(`Cannot reject job with status '${job.status}'. Job must be in REQUESTED state.`, 400);
    }

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'REJECTED',
        rejectionReason: reason || null,
      },
      include: { customer: true, worker: true, service: true },
    });

    return updatedJob;
  }

  /**
   * Worker starts an accepted job
   */
  static async startJob(jobId, workerUserId) {
    const job = await this._getJobForWorkerAction(jobId, workerUserId);

    if (job.status !== 'ACCEPTED') {
      throw new AppError(`Cannot start job with status '${job.status}'. Job must be in ACCEPTED state.`, 400);
    }

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'IN_PROGRESS',
        startedAt: new Date(),
      },
      include: { customer: true, worker: true, service: true },
    });

    return updatedJob;
  }

  /**
   * Worker marks an in-progress job as work completed
   */
  static async completeJob(jobId, workerUserId) {
    const job = await this._getJobForWorkerAction(jobId, workerUserId);

    if (job.status !== 'IN_PROGRESS') {
      throw new AppError(`Cannot mark work completed for job with status '${job.status}'. Job must be IN_PROGRESS.`, 400);
    }

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'WORK_COMPLETED',
        workCompletedAt: new Date(),
      },
      include: { customer: true, worker: true, service: true },
    });

    return updatedJob;
  }

  /**
   * Customer confirms job completion & increments worker totalJobs atomically
   */
  static async confirmJobCompletion(jobId, customerUserId) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { worker: true },
    });

    if (!job) {
      throw new AppError('Job not found.', 404);
    }

    if (job.customerId !== customerUserId) {
      throw new AppError('Only the customer who created this booking can confirm completion.', 403);
    }

    if (job.status === 'COMPLETED') {
      throw new AppError('Job is already completed.', 400);
    }

    if (job.status !== 'WORK_COMPLETED') {
      throw new AppError(`Cannot confirm completion for job with status '${job.status}'. Work must be marked completed first.`, 400);
    }

    // Atomic Prisma Transaction: Update job status & Increment worker totalJobs
    const [updatedJob] = await prisma.$transaction([
      prisma.job.update({
        where: { id: jobId },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
        },
        include: { customer: true, worker: true, service: true },
      }),
      prisma.workerProfile.update({
        where: { id: job.workerId },
        data: {
          totalJobs: { increment: 1 },
        },
      }),
    ]);

    return updatedJob;
  }

  /**
   * Customer or Worker cancels a job
   */
  static async cancelJob(jobId, requestingUser, reason) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { worker: true },
    });

    if (!job) {
      throw new AppError('Job not found.', 404);
    }

    const isCustomer = job.customerId === requestingUser.id;
    const isWorker = job.worker?.userId === requestingUser.id;

    if (!isCustomer && !isWorker) {
      throw new AppError('You are not authorized to cancel this job.', 403);
    }

    // Rule: Customer can cancel if REQUESTED or ACCEPTED. Worker can cancel if ACCEPTED.
    if (isCustomer && !['REQUESTED', 'ACCEPTED'].includes(job.status)) {
      throw new AppError(`Customer cannot cancel job with status '${job.status}'.`, 400);
    }

    if (isWorker && job.status !== 'ACCEPTED') {
      throw new AppError(`Worker cannot cancel job with status '${job.status}'.`, 400);
    }

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancellationReason: reason || null,
      },
      include: { customer: true, worker: true, service: true },
    });

    return updatedJob;
  }

  /**
   * Internal helper to verify worker ownership for worker action endpoints
   */
  static async _getJobForWorkerAction(jobId, workerUserId) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { worker: true },
    });

    if (!job) {
      throw new AppError('Job not found.', 404);
    }

    if (!job.worker || job.worker.userId !== workerUserId) {
      throw new AppError('You are not authorized to perform actions on this job.', 403);
    }

    return job;
  }

  /**
   * Worker attaches material bill & cost breakdown to a job
   */
  static async attachMaterialBill({
    workerUserId,
    jobId,
    materialCost,
    materialBillUrl,
    materialBillNotes,
  }) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        worker: true,
        customer: true,
        service: true,
      },
    });

    if (!job) {
      throw new AppError(`Job with ID '${jobId}' not found.`, 404);
    }

    if (!job.worker || job.worker.userId !== workerUserId) {
      throw new AppError('Only the assigned worker can attach a material bill to this job.', 403);
    }

    if (job.status !== 'IN_PROGRESS' && job.status !== 'WORK_COMPLETED' && job.status !== 'ACCEPTED') {
      throw new AppError(`Material bills can only be attached to active jobs. Current status is '${job.status}'.`, 400);
    }

    const costNum = parseFloat(materialCost);
    const laborCost = job.estimatedPrice !== null ? parseFloat(job.estimatedPrice) : 0.0;
    const newFinalPrice = laborCost + costNum;

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        materialCost: costNum,
        materialBillUrl: materialBillUrl ? materialBillUrl.trim() : job.materialBillUrl,
        materialBillNotes: materialBillNotes ? materialBillNotes.trim() : job.materialBillNotes,
        finalPrice: newFinalPrice,
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        worker: { select: { id: true, userId: true } },
        service: true,
      },
    });

    // Emit notification to customer
    await NotificationService.createNotification({
      userId: job.customerId,
      type: 'JOB_UPDATE',
      title: 'Material Bill Attached',
      message: `Worker attached a material bill of ₹${costNum}. Total job price updated to ₹${newFinalPrice}.`,
    });

    return updatedJob;
  }
}

module.exports = JobService;
