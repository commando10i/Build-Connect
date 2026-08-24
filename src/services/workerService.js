/**
 * Worker Service
 * Implements business logic for Worker Profile, Services, and Availability management.
 */

const { prisma } = require('../config/database');
const AppError = require('../utils/appError');

class WorkerService {
  /**
   * Create a new worker profile for authenticated user
   * @param {string} userId - Authenticated user UUID
   * @param {object} profileData - { bio, experienceYears, hourlyRate, latitude, longitude }
   */
  static async createProfile(userId, profileData) {
    // Check if worker profile already exists
    const existingProfile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (existingProfile) {
      throw new AppError('Worker profile already exists for this user. Use update profile instead.', 409);
    }

    // Sanitize input - whitelist allowed fields only
    const cleanData = {
      userId,
      bio: profileData.bio ? profileData.bio.trim() : null,
      experienceYears: profileData.experienceYears !== undefined ? parseInt(profileData.experienceYears, 10) : 0,
      hourlyRate: profileData.hourlyRate !== undefined ? parseFloat(profileData.hourlyRate) : null,
      latitude: profileData.latitude !== undefined ? parseFloat(profileData.latitude) : null,
      longitude: profileData.longitude !== undefined ? parseFloat(profileData.longitude) : null,
      // Protected fields enforced by backend logic:
      verificationStatus: 'PENDING',
      availabilityStatus: 'AVAILABLE',
      averageRating: 0.0,
      totalJobs: 0,
    };

    const created = await prisma.workerProfile.create({
      data: cleanData,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
          },
        },
      },
    });

    return created;
  }

  /**
   * Retrieve the authenticated worker's profile with services and availability
   * @param {string} userId - Authenticated user UUID
   */
  static async getProfileByUserId(userId) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            accountStatus: true,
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
          select: {
            id: true,
            documentType: true,
            documentUrl: true,
            verificationStatus: true,
            verifiedAt: true,
            rejectionReason: true,
            createdAt: true,
          },
        },
      },
    });

    if (!profile) {
      throw new AppError('Worker profile not found. Please create your profile first.', 404);
    }

    return profile;
  }

  /**
   * Retrieve a safe public worker profile for customers and employers
   * @param {string} workerId - WorkerProfile UUID or User UUID
   */
  static async getPublicProfileById(workerId) {
    const worker = await prisma.workerProfile.findFirst({
      where: {
        OR: [{ id: workerId }, { userId: workerId }],
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
        services: {
          include: {
            service: true,
          },
        },
        availabilities: {
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
          select: {
            id: true,
            dayOfWeek: true,
            startTime: true,
            endTime: true,
            isAvailable: true,
          },
        },
      },
    });

    if (!worker) {
      throw new AppError('Worker profile not found.', 404);
    }

    return {
      id: worker.id,
      workerId: worker.id,
      userId: worker.userId,
      name: worker.user.name,
      bio: worker.bio,
      experienceYears: worker.experienceYears,
      hourlyRate: worker.hourlyRate !== null ? Number(worker.hourlyRate) : null,
      latitude: worker.latitude,
      longitude: worker.longitude,
      availabilityStatus: worker.availabilityStatus,
      verificationStatus: worker.verificationStatus,
      averageRating: worker.averageRating,
      totalJobs: worker.totalJobs,
      services: worker.services.map((ws) => ({
        id: ws.service.id,
        name: ws.service.name,
        slug: ws.service.slug,
        category: ws.service.category,
        customRate: ws.customRate !== null ? Number(ws.customRate) : null,
        experienceMonths: ws.experienceMonths,
      })),
      availabilities: worker.availabilities,
    };
  }

  /**
   * Update the authenticated worker's profile
   * @param {string} userId - Authenticated user UUID
   * @param {object} updateData - Allowed fields: { bio, experienceYears, hourlyRate, latitude, longitude, availabilityStatus }
   */
  static async updateProfile(userId, updateData) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found. Please create your profile first.', 404);
    }

    // Whitelist and format allowed fields ONLY
    const dataToUpdate = {};
    if (updateData.bio !== undefined) dataToUpdate.bio = updateData.bio ? updateData.bio.trim() : null;
    if (updateData.experienceYears !== undefined) dataToUpdate.experienceYears = parseInt(updateData.experienceYears, 10);
    if (updateData.hourlyRate !== undefined) dataToUpdate.hourlyRate = parseFloat(updateData.hourlyRate);
    if (updateData.latitude !== undefined) dataToUpdate.latitude = parseFloat(updateData.latitude);
    if (updateData.longitude !== undefined) dataToUpdate.longitude = parseFloat(updateData.longitude);
    if (updateData.availabilityStatus !== undefined) dataToUpdate.availabilityStatus = updateData.availabilityStatus.toUpperCase();

    // Explicitly ignore any attempt to modify verificationStatus, averageRating, totalJobs, userId, verifiedBy, verifiedAt, rejectionReason

    const updated = await prisma.workerProfile.update({
      where: { id: profile.id },
      data: dataToUpdate,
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

    return updated;
  }

  /**
   * Add a service to the authenticated worker's profile
   * @param {string} userId - Authenticated user UUID
   * @param {string} serviceId - Service UUID
   * @param {number} [customRate] - Optional custom rate override
   * @param {number} [experienceMonths] - Optional experience months
   */
  static async addService(userId, serviceId, customRate, experienceMonths) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found. Please create your profile first before adding services.', 404);
    }

    // Verify service exists in database
    const service = await prisma.service.findUnique({
      where: { id: serviceId },
    });

    if (!service) {
      throw new AppError('Service not found in master catalog.', 404);
    }

    // Prevent duplicate worker-service relation
    const existingRelation = await prisma.workerService.findUnique({
      where: {
        workerId_serviceId: {
          workerId: profile.id,
          serviceId: service.id,
        },
      },
    });

    if (existingRelation) {
      throw new AppError('Service is already associated with your worker profile.', 409);
    }

    const created = await prisma.workerService.create({
      data: {
        workerId: profile.id,
        serviceId: service.id,
        customRate: customRate !== undefined ? parseFloat(customRate) : null,
        experienceMonths: experienceMonths !== undefined ? parseInt(experienceMonths, 10) : null,
      },
      include: {
        service: true,
      },
    });

    return created;
  }

  /**
   * Remove a service from the authenticated worker's profile
   * @param {string} userId - Authenticated user UUID
   * @param {string} serviceId - Service UUID
   */
  static async removeService(userId, serviceId) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found.', 404);
    }

    const relation = await prisma.workerService.findUnique({
      where: {
        workerId_serviceId: {
          workerId: profile.id,
          serviceId,
        },
      },
    });

    if (!relation) {
      throw new AppError('Service association not found for your profile.', 404);
    }

    await prisma.workerService.delete({
      where: {
        id: relation.id,
      },
    });

    return { message: 'Service removed successfully from your profile.' };
  }

  /**
   * Get all services associated with the authenticated worker
   * @param {string} userId - Authenticated user UUID
   */
  static async getWorkerServices(userId) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found.', 404);
    }

    const services = await prisma.workerService.findMany({
      where: { workerId: profile.id },
      include: { service: true },
      orderBy: { createdAt: 'desc' },
    });

    return services;
  }

  /**
   * Add an availability schedule slot for the authenticated worker
   * @param {string} userId - Authenticated user UUID
   * @param {object} slot - { dayOfWeek, startTime, endTime, isAvailable }
   */
  static async addAvailability(userId, { dayOfWeek, startTime, endTime, isAvailable = true }) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found.', 404);
    }

    // Check for exact duplicate slot on the same day
    const existing = await prisma.workerAvailability.findFirst({
      where: {
        workerId: profile.id,
        dayOfWeek: parseInt(dayOfWeek, 10),
        startTime,
        endTime,
      },
    });

    if (existing) {
      throw new AppError('An availability slot with the exact same time range already exists for this day.', 409);
    }

    const created = await prisma.workerAvailability.create({
      data: {
        workerId: profile.id,
        dayOfWeek: parseInt(dayOfWeek, 10),
        startTime,
        endTime,
        isAvailable: isAvailable !== undefined ? Boolean(isAvailable) : true,
      },
    });

    return created;
  }

  /**
   * Update an availability schedule slot
   * @param {string} userId - Authenticated user UUID
   * @param {string} availabilityId - Availability UUID
   * @param {object} updateData - { dayOfWeek, startTime, endTime, isAvailable }
   */
  static async updateAvailability(userId, availabilityId, updateData) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found.', 404);
    }

    const slot = await prisma.workerAvailability.findUnique({
      where: { id: availabilityId },
    });

    if (!slot || slot.workerId !== profile.id) {
      throw new AppError('Availability slot not found or not owned by you.', 404);
    }

    const updated = await prisma.workerAvailability.update({
      where: { id: availabilityId },
      data: {
        dayOfWeek: updateData.dayOfWeek !== undefined ? parseInt(updateData.dayOfWeek, 10) : undefined,
        startTime: updateData.startTime !== undefined ? updateData.startTime : undefined,
        endTime: updateData.endTime !== undefined ? updateData.endTime : undefined,
        isAvailable: updateData.isAvailable !== undefined ? Boolean(updateData.isAvailable) : undefined,
      },
    });

    return updated;
  }

  /**
   * Delete an availability schedule slot
   * @param {string} userId - Authenticated user UUID
   * @param {string} availabilityId - Availability UUID
   */
  static async deleteAvailability(userId, availabilityId) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found.', 404);
    }

    const slot = await prisma.workerAvailability.findUnique({
      where: { id: availabilityId },
    });

    if (!slot || slot.workerId !== profile.id) {
      throw new AppError('Availability slot not found or not owned by you.', 404);
    }

    await prisma.workerAvailability.delete({
      where: { id: availabilityId },
    });

    return { message: 'Availability slot deleted successfully.' };
  }

  /**
   * Get all availability slots for the authenticated worker
   * @param {string} userId - Authenticated user UUID
   */
  static async getWorkerAvailability(userId) {
    const profile = await prisma.workerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new AppError('Worker profile not found.', 404);
    }

    const availability = await prisma.workerAvailability.findMany({
      where: { workerId: profile.id },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });

    return availability;
  }
}

module.exports = WorkerService;
