/**
 * Verification Service (Admin)
 * Implements business logic for admin review, approval prerequisite enforcement, and audit-logged rejection.
 */

const { prisma } = require('../config/database');
const AppError = require('../utils/appError');

class VerificationService {
  /**
   * Get all workers pending admin verification
   */
  static async getPendingWorkers() {
    const pendingWorkers = await prisma.workerProfile.findMany({
      where: { verificationStatus: 'PENDING' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            createdAt: true,
          },
        },
        services: {
          include: {
            service: true,
          },
        },
        documents: {
          select: {
            id: true,
            documentType: true,
            documentUrl: true,
            verificationStatus: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return pendingWorkers.map((worker) => ({
      workerId: worker.id,
      userId: worker.userId,
      name: worker.user.name,
      email: worker.user.email,
      phone: worker.user.phone,
      bio: worker.bio,
      experienceYears: worker.experienceYears,
      hourlyRate: worker.hourlyRate,
      verificationStatus: worker.verificationStatus,
      servicesCount: worker.services.length,
      documentsCount: worker.documents.length,
      createdAt: worker.createdAt,
    }));
  }

  /**
   * Get full verification dossier for a specific worker
   * @param {string} workerId - WorkerProfile UUID
   */
  static async getWorkerVerificationDossier(workerId) {
    const worker = await prisma.workerProfile.findUnique({
      where: { id: workerId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            accountStatus: true,
            createdAt: true,
          },
        },
        services: {
          include: {
            service: true,
          },
        },
        availabilities: {
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        },
        documents: {
          orderBy: { createdAt: 'desc' },
        },
        verifiedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!worker) {
      throw new AppError('Worker profile not found.', 404);
    }

    return worker;
  }

  /**
   * Approve and verify a worker after validating onboarding prerequisites
   * @param {string} adminId - Authenticated admin user UUID
   * @param {string} workerId - WorkerProfile UUID
   */
  static async verifyWorker(adminId, workerId) {
    const worker = await prisma.workerProfile.findUnique({
      where: { id: workerId },
      include: {
        services: true,
        documents: true,
      },
    });

    if (!worker) {
      throw new AppError('Worker profile not found.', 404);
    }

    // Enforce minimum onboarding requirements before verification
    const hasServices = worker.services && worker.services.length > 0;
    const hasDocuments = worker.documents && worker.documents.length > 0;

    if (!hasServices || !hasDocuments) {
      throw new AppError(
        'Worker has not completed the required verification information (profile, at least one service, and at least one document are required).',
        400
      );
    }

    const verificationTimestamp = new Date();

    // 1. Update WorkerProfile status
    const verifiedWorker = await prisma.workerProfile.update({
      where: { id: workerId },
      data: {
        verificationStatus: 'VERIFIED',
        verifiedById: adminId,
        verifiedAt: verificationTimestamp,
        rejectionReason: null,
      },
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
    });

    // 2. Mark worker's pending documents as VERIFIED
    await prisma.workerDocument.updateMany({
      where: {
        workerId,
        verificationStatus: 'PENDING',
      },
      data: {
        verificationStatus: 'VERIFIED',
        verifiedById: adminId,
        verifiedAt: verificationTimestamp,
        rejectionReason: null,
      },
    });

    return verifiedWorker;
  }

  /**
   * Reject a worker verification with an audit-logged rejection reason
   * @param {string} adminId - Authenticated admin user UUID
   * @param {string} workerId - WorkerProfile UUID
   * @param {string} reason - Detailed rejection explanation
   */
  static async rejectWorker(adminId, workerId, reason) {
    const worker = await prisma.workerProfile.findUnique({
      where: { id: workerId },
    });

    if (!worker) {
      throw new AppError('Worker profile not found.', 404);
    }

    const rejectionTimestamp = new Date();
    const cleanReason = reason.trim();

    // 1. Update WorkerProfile status
    const rejectedWorker = await prisma.workerProfile.update({
      where: { id: workerId },
      data: {
        verificationStatus: 'REJECTED',
        verifiedById: adminId,
        verifiedAt: rejectionTimestamp,
        rejectionReason: cleanReason,
      },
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
    });

    // 2. Mark worker's pending documents as REJECTED
    await prisma.workerDocument.updateMany({
      where: {
        workerId,
        verificationStatus: 'PENDING',
      },
      data: {
        verificationStatus: 'REJECTED',
        verifiedById: adminId,
        verifiedAt: rejectionTimestamp,
        rejectionReason: cleanReason,
      },
    });

    return rejectedWorker;
  }
}

module.exports = VerificationService;
