/**
 * Document Service
 * Handles KYC document submissions, retrieval, deletion, and verification status calculation.
 */

const { prisma } = require('../config/database');
const AppError = require('../utils/appError');

class DocumentService {
  /**
   * Submit a new verification document for the authenticated worker
   * @param {string} userId - Authenticated user UUID
   * @param {object} docData - { documentType, documentUrl }
   */
  static async submitDocument(userId, { documentType, documentUrl }) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found. Please create your profile before submitting documents.', 404);
    }

    // Force verificationStatus to PENDING regardless of any client-submitted status
    const createdDoc = await prisma.workerDocument.create({
      data: {
        workerId: profile.id,
        documentType: documentType.toUpperCase(),
        documentUrl: documentUrl.trim(),
        verificationStatus: 'PENDING',
        verifiedById: null,
        verifiedAt: null,
        rejectionReason: null,
      },
    });

    return createdDoc;
  }

  /**
   * Get all submitted documents belonging to the authenticated worker
   * @param {string} userId - Authenticated user UUID
   */
  static async getWorkerDocuments(userId) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found.', 404);
    }

    const documents = await prisma.workerDocument.findMany({
      where: { workerId: profile.id },
      orderBy: { createdAt: 'desc' },
    });

    return documents;
  }

  /**
   * Delete a document belonging to the authenticated worker
   * @param {string} userId - Authenticated user UUID
   * @param {string} documentId - Document UUID
   */
  static async deleteDocument(userId, documentId) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found.', 404);
    }

    const document = await prisma.workerDocument.findUnique({
      where: { id: documentId },
    });

    if (!document || document.workerId !== profile.id) {
      throw new AppError('Document not found or not owned by you.', 404);
    }

    await prisma.workerDocument.delete({
      where: { id: documentId },
    });

    return { message: 'Document deleted successfully.' };
  }

  /**
   * Calculate aggregated verification summary for the worker dashboard
   * @param {string} userId - Authenticated user UUID
   */
  static async getVerificationStatus(userId) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
      include: {
        services: true,
        documents: true,
      },
    });

    if (!profile) {
      throw new AppError('Worker profile not found.', 404);
    }

    const totalDocs = profile.documents.length;
    const verifiedDocs = profile.documents.filter((d) => d.verificationStatus === 'VERIFIED').length;
    const rejectedDocs = profile.documents.filter((d) => d.verificationStatus === 'REJECTED').length;
    const servicesCount = profile.services.length;

    const isProfileComplete = Boolean(
      profile.bio &&
      profile.hourlyRate &&
      servicesCount >= 1 &&
      totalDocs >= 1
    );

    return {
      verificationStatus: profile.verificationStatus,
      rejectionReason: profile.rejectionReason,
      verifiedAt: profile.verifiedAt,
      documentsSubmitted: totalDocs,
      documentsVerified: verifiedDocs,
      documentsRejected: rejectedDocs,
      servicesAdded: servicesCount,
      isProfileComplete,
    };
  }
}

module.exports = DocumentService;
