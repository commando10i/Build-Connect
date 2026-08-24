/**
 * BuildConnect Step 3 Worker Onboarding & Admin Verification Tests
 * Tests all 20 required worker onboarding, skill association, document submission, and admin verification flows.
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app');
const { prisma } = require('../src/config/database');
const JwtUtils = require('../src/utils/jwt');

describe('Step 3: Worker Onboarding & Admin Verification Endpoints', () => {
  // In-memory mock database collections
  let users = [];
  let workerProfiles = [];
  let services = [];
  let workerServices = [];
  let workerAvailabilities = [];
  let workerDocuments = [];

  // Helper tokens
  let worker1Token, worker2Token, customerToken, adminToken;
  let worker1User, worker2User, customerUser, adminUser;
  let testService1, testService2;

  beforeEach(async () => {
    // Reset collections
    users = [];
    workerProfiles = [];
    services = [];
    workerServices = [];
    workerAvailabilities = [];
    workerDocuments = [];

    // Seed test services
    testService1 = {
      id: 'srv-electrician-1',
      name: 'Electrician',
      slug: 'electrician',
      category: 'Electrical',
      description: 'Electrical repair and fittings',
      isActive: true,
    };
    testService2 = {
      id: 'srv-plumber-2',
      name: 'Plumber',
      slug: 'plumber',
      category: 'Plumbing',
      description: 'Plumbing repairs',
      isActive: true,
    };
    services.push(testService1, testService2);

    // Seed test users
    const defaultHash = await bcrypt.hash('Password123!', 10);

    worker1User = {
      id: 'usr-worker-1',
      name: 'Ramesh Electrician',
      email: 'ramesh@example.com',
      phone: '9876543201',
      passwordHash: defaultHash,
      role: 'WORKER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    worker2User = {
      id: 'usr-worker-2',
      name: 'Suresh Plumber',
      email: 'suresh@example.com',
      phone: '9876543202',
      passwordHash: defaultHash,
      role: 'WORKER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    customerUser = {
      id: 'usr-customer-1',
      name: 'Anjali Customer',
      email: 'anjali@example.com',
      phone: '9876543203',
      passwordHash: defaultHash,
      role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    adminUser = {
      id: 'usr-admin-1',
      name: 'Super Admin',
      email: 'admin@buildconnect.com',
      phone: '9999999999',
      passwordHash: defaultHash,
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    users.push(worker1User, worker2User, customerUser, adminUser);

    // Issue JWTs
    worker1Token = JwtUtils.generateToken({ userId: worker1User.id, role: worker1User.role });
    worker2Token = JwtUtils.generateToken({ userId: worker2User.id, role: worker2User.role });
    customerToken = JwtUtils.generateToken({ userId: customerUser.id, role: customerUser.role });
    adminToken = JwtUtils.generateToken({ userId: adminUser.id, role: adminUser.role });

    // Mock Prisma Methods
    prisma.user.findUnique = async ({ where, select }) => {
      let u = null;
      if (where.id) u = users.find((x) => x.id === where.id) || null;
      else if (where.email) u = users.find((x) => x.email.toLowerCase() === where.email.toLowerCase()) || null;
      else if (where.phone) u = users.find((x) => x.phone === where.phone) || null;

      if (!u) return null;
      if (select) {
        const out = {};
        for (const k of Object.keys(select)) if (select[k] && u[k] !== undefined) out[k] = u[k];
        return out;
      }
      return { ...u };
    };

    prisma.workerProfile.findUnique = async ({ where, include }) => {
      let wp = null;
      if (where.id) wp = workerProfiles.find((x) => x.id === where.id) || null;
      else if (where.userId) wp = workerProfiles.find((x) => x.userId === where.userId) || null;

      if (!wp) return null;
      const res = { ...wp };
      if (include) {
        if (include.user) {
          const u = users.find((x) => x.id === wp.userId);
          res.user = u ? { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, accountStatus: u.accountStatus } : null;
        }
        if (include.services) {
          res.services = workerServices
            .filter((ws) => ws.workerId === wp.id)
            .map((ws) => ({ ...ws, service: services.find((s) => s.id === ws.serviceId) || null }));
        }
        if (include.availabilities) {
          res.availabilities = workerAvailabilities.filter((a) => a.workerId === wp.id);
        }
        if (include.documents) {
          res.documents = workerDocuments.filter((d) => d.workerId === wp.id);
        }
        if (include.verifiedBy && wp.verifiedById) {
          const adm = users.find((x) => x.id === wp.verifiedById);
          res.verifiedBy = adm ? { id: adm.id, name: adm.name, email: adm.email } : null;
        }
      }
      return res;
    };

    prisma.workerProfile.findMany = async ({ where, include }) => {
      let list = [...workerProfiles];
      if (where?.verificationStatus) {
        list = list.filter((wp) => wp.verificationStatus === where.verificationStatus);
      }
      return list.map((wp) => {
        const res = { ...wp };
        if (include?.user) {
          const u = users.find((x) => x.id === wp.userId);
          res.user = u ? { id: u.id, name: u.name, email: u.email, phone: u.phone, createdAt: u.createdAt } : null;
        }
        if (include?.services) {
          res.services = workerServices
            .filter((ws) => ws.workerId === wp.id)
            .map((ws) => ({ ...ws, service: services.find((s) => s.id === ws.serviceId) }));
        }
        if (include?.documents) {
          res.documents = workerDocuments.filter((d) => d.workerId === wp.id);
        }
        return res;
      });
    };

    prisma.workerProfile.create = async ({ data, include }) => {
      const newWp = {
        id: `wp-${workerProfiles.length + 1}`,
        userId: data.userId,
        bio: data.bio || null,
        experienceYears: data.experienceYears !== undefined ? data.experienceYears : 0,
        hourlyRate: data.hourlyRate !== undefined ? data.hourlyRate : null,
        latitude: data.latitude !== undefined ? data.latitude : null,
        longitude: data.longitude !== undefined ? data.longitude : null,
        availabilityStatus: data.availabilityStatus || 'AVAILABLE',
        verificationStatus: data.verificationStatus || 'PENDING',
        verifiedById: data.verifiedById || null,
        verifiedAt: data.verifiedAt || null,
        rejectionReason: data.rejectionReason || null,
        averageRating: 0.0,
        totalJobs: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      workerProfiles.push(newWp);

      const res = { ...newWp };
      if (include?.user) {
        const u = users.find((x) => x.id === newWp.userId);
        res.user = u ? { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role } : null;
      }
      return res;
    };

    prisma.workerProfile.update = async ({ where, data, include }) => {
      const idx = workerProfiles.findIndex((x) => x.id === where.id);
      if (idx === -1) throw new Error('WorkerProfile not found');

      const existing = workerProfiles[idx];
      const updated = {
        ...existing,
        ...data,
        updatedAt: new Date(),
      };
      workerProfiles[idx] = updated;

      const res = { ...updated };
      if (include?.user) {
        const u = users.find((x) => x.id === updated.userId);
        res.user = u ? { id: u.id, name: u.name, email: u.email, phone: u.phone } : null;
      }
      return res;
    };

    prisma.service.findUnique = async ({ where }) => {
      if (where.id) return services.find((s) => s.id === where.id) || null;
      if (where.slug) return services.find((s) => s.slug === where.slug) || null;
      return null;
    };

    prisma.workerService.findUnique = async ({ where }) => {
      if (where.workerId_serviceId) {
        const { workerId, serviceId } = where.workerId_serviceId;
        return workerServices.find((ws) => ws.workerId === workerId && ws.serviceId === serviceId) || null;
      }
      if (where.id) return workerServices.find((ws) => ws.id === where.id) || null;
      return null;
    };

    prisma.workerService.create = async ({ data, include }) => {
      const newWs = {
        id: `ws-${workerServices.length + 1}`,
        workerId: data.workerId,
        serviceId: data.serviceId,
        customRate: data.customRate || null,
        experienceMonths: data.experienceMonths || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      workerServices.push(newWs);
      const res = { ...newWs };
      if (include?.service) {
        res.service = services.find((s) => s.id === data.serviceId) || null;
      }
      return res;
    };

    prisma.workerService.delete = async ({ where }) => {
      const idx = workerServices.findIndex((ws) => ws.id === where.id);
      if (idx !== -1) workerServices.splice(idx, 1);
      return { id: where.id };
    };

    prisma.workerService.findMany = async ({ where, include }) => {
      let list = workerServices.filter((ws) => ws.workerId === where.workerId);
      if (include?.service) {
        list = list.map((ws) => ({
          ...ws,
          service: services.find((s) => s.id === ws.serviceId) || null,
        }));
      }
      return list;
    };

    prisma.workerAvailability.findFirst = async ({ where }) => {
      return (
        workerAvailabilities.find(
          (a) =>
            a.workerId === where.workerId &&
            a.dayOfWeek === where.dayOfWeek &&
            a.startTime === where.startTime &&
            a.endTime === where.endTime
        ) || null
      );
    };

    prisma.workerAvailability.findUnique = async ({ where }) => {
      return workerAvailabilities.find((a) => a.id === where.id) || null;
    };

    prisma.workerAvailability.create = async ({ data }) => {
      const newA = {
        id: `avail-${workerAvailabilities.length + 1}`,
        workerId: data.workerId,
        dayOfWeek: data.dayOfWeek,
        startTime: data.startTime,
        endTime: data.endTime,
        isAvailable: data.isAvailable !== undefined ? data.isAvailable : true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      workerAvailabilities.push(newA);
      return newA;
    };

    prisma.workerAvailability.update = async ({ where, data }) => {
      const idx = workerAvailabilities.findIndex((a) => a.id === where.id);
      if (idx === -1) throw new Error('Availability not found');
      workerAvailabilities[idx] = { ...workerAvailabilities[idx], ...data, updatedAt: new Date() };
      return workerAvailabilities[idx];
    };

    prisma.workerAvailability.delete = async ({ where }) => {
      const idx = workerAvailabilities.findIndex((a) => a.id === where.id);
      if (idx !== -1) workerAvailabilities.splice(idx, 1);
      return { id: where.id };
    };

    prisma.workerAvailability.findMany = async ({ where }) => {
      return workerAvailabilities.filter((a) => a.workerId === where.workerId);
    };

    prisma.workerDocument.create = async ({ data }) => {
      const newDoc = {
        id: `doc-${workerDocuments.length + 1}`,
        workerId: data.workerId,
        documentType: data.documentType,
        documentUrl: data.documentUrl,
        verificationStatus: data.verificationStatus || 'PENDING',
        verifiedById: null,
        verifiedAt: null,
        rejectionReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      workerDocuments.push(newDoc);
      return newDoc;
    };

    prisma.workerDocument.findMany = async ({ where }) => {
      return workerDocuments.filter((d) => d.workerId === where.workerId);
    };

    prisma.workerDocument.findUnique = async ({ where }) => {
      return workerDocuments.find((d) => d.id === where.id) || null;
    };

    prisma.workerDocument.delete = async ({ where }) => {
      const idx = workerDocuments.findIndex((d) => d.id === where.id);
      if (idx !== -1) workerDocuments.splice(idx, 1);
      return { id: where.id };
    };

    prisma.workerDocument.updateMany = async ({ where, data }) => {
      let count = 0;
      for (const doc of workerDocuments) {
        if (doc.workerId === where.workerId && (!where.verificationStatus || doc.verificationStatus === where.verificationStatus)) {
          Object.assign(doc, data, { updatedAt: new Date() });
          count++;
        }
      }
      return { count };
    };
  });

  // TEST 1: Register/login as WORKER
  it('TEST 1: Register/login as WORKER -> Successful authentication', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'ramesh@example.com',
        password: 'Password123!',
      });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.user.role, 'WORKER');
    assert.ok(res.body.data.token);
  });

  // TEST 2: Create worker profile
  it('TEST 2: Create worker profile -> Profile created (201)', async () => {
    const res = await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        bio: 'Experienced residential and industrial electrician.',
        experienceYears: 8,
        hourlyRate: 500,
        latitude: 28.67,
        longitude: 77.43,
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.experienceYears, 8);
    assert.strictEqual(res.body.data.verificationStatus, 'PENDING');
    assert.strictEqual(res.body.data.averageRating, 0.0);
  });

  // TEST 3: Get /api/workers/me
  it('TEST 3: Get /api/workers/me -> Own profile returned (200)', async () => {
    // Create profile first
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        bio: 'Professional electrician',
        experienceYears: 5,
        hourlyRate: 450,
      });

    const res = await request(app)
      .get('/api/workers/me')
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.bio, 'Professional electrician');
    assert.strictEqual(res.body.data.user.email, 'ramesh@example.com');
  });

  // TEST 4: Update own profile
  it('TEST 4: Update own profile -> Successful (200)', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        bio: 'Old bio',
        experienceYears: 3,
        hourlyRate: 300,
      });

    const res = await request(app)
      .patch('/api/workers/me')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        bio: 'Updated master electrician bio',
        hourlyRate: 600,
        availabilityStatus: 'BUSY',
      });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.bio, 'Updated master electrician bio');
    assert.strictEqual(res.body.data.hourlyRate, 600);
    assert.strictEqual(res.body.data.availabilityStatus, 'BUSY');
  });

  // TEST 5: Attempt to modify verificationStatus from worker API
  it('TEST 5: Attempt to modify verificationStatus from worker API -> Ignored / remains PENDING', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        bio: 'Worker Bio',
        experienceYears: 4,
        hourlyRate: 400,
      });

    const res = await request(app)
      .patch('/api/workers/me')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        verificationStatus: 'VERIFIED',
        bio: 'Hacked attempt',
      });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.verificationStatus, 'PENDING', 'verificationStatus must NOT be changed by worker');
  });

  // TEST 6: Add valid service
  it('TEST 6: Add valid service -> WorkerService created (201)', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Electrician', experienceYears: 5, hourlyRate: 500 });

    const res = await request(app)
      .post('/api/workers/me/services')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        serviceId: testService1.id,
        customRate: 550,
        experienceMonths: 60,
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.service.name, 'Electrician');
  });

  // TEST 7: Add same service twice -> Duplicate prevented (409)
  it('TEST 7: Add same service twice -> Duplicate prevented (409)', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Electrician', experienceYears: 5, hourlyRate: 500 });

    // First add
    await request(app)
      .post('/api/workers/me/services')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ serviceId: testService1.id });

    // Second add attempt
    const res = await request(app)
      .post('/api/workers/me/services')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ serviceId: testService1.id });

    assert.strictEqual(res.statusCode, 409);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('already associated'));
  });

  // TEST 8: Remove service
  it('TEST 8: Remove service -> Successful (200)', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Electrician', experienceYears: 5, hourlyRate: 500 });

    await request(app)
      .post('/api/workers/me/services')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ serviceId: testService1.id });

    const res = await request(app)
      .delete(`/api/workers/me/services/${testService1.id}`)
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
  });

  // TEST 9: Submit verification document -> Status PENDING
  it('TEST 9: Submit verification document -> Status PENDING (201)', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Electrician', experienceYears: 5, hourlyRate: 500 });

    const res = await request(app)
      .post('/api/workers/me/documents')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        documentType: 'SKILL_CERTIFICATE',
        documentUrl: 'https://storage.buildconnect.com/docs/cert-123.pdf',
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.verificationStatus, 'PENDING');
    assert.strictEqual(res.body.data.documentType, 'SKILL_CERTIFICATE');
  });

  // TEST 10: Attempt to submit document with VERIFIED status -> Ignored / remains PENDING
  it('TEST 10: Attempt to submit document with VERIFIED status -> Remains PENDING (201)', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Electrician', experienceYears: 5, hourlyRate: 500 });

    const res = await request(app)
      .post('/api/workers/me/documents')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        documentType: 'AADHAAR',
        documentUrl: 'https://storage.buildconnect.com/docs/aadhaar.pdf',
        verificationStatus: 'VERIFIED',
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.data.verificationStatus, 'PENDING');
  });

  // TEST 11: Check verification status
  it('TEST 11: Check verification status -> Returns PENDING summary (200)', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Electrician', experienceYears: 5, hourlyRate: 500 });

    await request(app)
      .post('/api/workers/me/services')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ serviceId: testService1.id });

    await request(app)
      .post('/api/workers/me/documents')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ documentType: 'TRADE_CERTIFICATE', documentUrl: 'https://docs.test/cert.pdf' });

    const res = await request(app)
      .get('/api/workers/me/verification-status')
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.verificationStatus, 'PENDING');
    assert.strictEqual(res.body.data.documentsSubmitted, 1);
    assert.strictEqual(res.body.data.servicesAdded, 1);
    assert.strictEqual(res.body.data.isProfileComplete, true);
  });

  // TEST 12: Login as CUSTOMER and access worker management endpoint -> 403
  it('TEST 12: Login as CUSTOMER and access worker endpoint -> 403 Forbidden', async () => {
    const res = await request(app)
      .get('/api/workers/me')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('permission'));
  });

  // TEST 13: Login as WORKER and access admin verification endpoint -> 403
  it('TEST 13: Login as WORKER and access admin verification endpoint -> 403 Forbidden', async () => {
    const res = await request(app)
      .get('/api/admin/workers/pending-verification')
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 14: Login as ADMIN and view pending workers -> 200
  it('TEST 14: Login as ADMIN and view pending workers -> 200 OK', async () => {
    // Create pending worker profile
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Electrician', experienceYears: 5, hourlyRate: 500 });

    const res = await request(app)
      .get('/api/admin/workers/pending-verification')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.strictEqual(res.body.data.length, 1);
    assert.strictEqual(res.body.data[0].email, 'ramesh@example.com');
  });

  // TEST 15: Admin attempts to verify incomplete worker -> Rejected (400)
  it('TEST 15: Admin attempts to verify incomplete worker -> Rejected (400)', async () => {
    // Create worker profile without services or documents
    const profileRes = await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Incomplete Worker', experienceYears: 1, hourlyRate: 200 });

    const workerId = profileRes.body.data.id;

    const res = await request(app)
      .patch(`/api/admin/workers/${workerId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`);

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('required verification information'));
  });

  // TEST 16: Admin verifies complete worker -> Status becomes VERIFIED
  it('TEST 16: Admin verifies complete worker -> Status becomes VERIFIED (200)', async () => {
    // Complete onboarding: Profile + Service + Document
    const profileRes = await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Complete Electrician', experienceYears: 6, hourlyRate: 500 });

    const workerId = profileRes.body.data.id;

    await request(app)
      .post('/api/workers/me/services')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ serviceId: testService1.id });

    await request(app)
      .post('/api/workers/me/documents')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ documentType: 'TRADE_CERTIFICATE', documentUrl: 'https://docs.test/cert.pdf' });

    // Admin verifies
    const res = await request(app)
      .patch(`/api/admin/workers/${workerId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.verificationStatus, 'VERIFIED');
    assert.strictEqual(res.body.data.verifiedById, adminUser.id);
  });

  // TEST 17: Admin rejects worker -> Status becomes REJECTED with reason
  it('TEST 17: Admin rejects worker -> Status becomes REJECTED and reason is stored (200)', async () => {
    const profileRes = await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Electrician', experienceYears: 2, hourlyRate: 300 });

    const workerId = profileRes.body.data.id;

    const res = await request(app)
      .patch(`/api/admin/workers/${workerId}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Trade certificate image is blurry and unreadable.' });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.verificationStatus, 'REJECTED');
    assert.strictEqual(res.body.data.rejectionReason, 'Trade certificate image is blurry and unreadable.');
  });

  // TEST 18: Worker attempts to access another worker's documents
  it("TEST 18: Worker attempts to access another worker's documents -> Denied/Isolated", async () => {
    // Worker 1 creates profile & document
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Worker 1', experienceYears: 3, hourlyRate: 300 });

    const docRes = await request(app)
      .post('/api/workers/me/documents')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ documentType: 'AADHAAR', documentUrl: 'https://docs.test/w1.pdf' });

    const doc1Id = docRes.body.data.id;

    // Worker 2 creates profile
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker2Token}`)
      .send({ bio: 'Worker 2', experienceYears: 4, hourlyRate: 400 });

    // Worker 2 attempts to delete Worker 1's document
    const res = await request(app)
      .delete(`/api/workers/me/documents/${doc1Id}`)
      .set('Authorization', `Bearer ${worker2Token}`);

    assert.strictEqual(res.statusCode, 404);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('not found or not owned'));
  });

  // TEST 19: Worker attempts to change totalJobs
  it('TEST 19: Worker attempts to change totalJobs -> Ignored / remains 0 (200)', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Worker 1', experienceYears: 3, hourlyRate: 300 });

    const res = await request(app)
      .patch('/api/workers/me')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ totalJobs: 999 });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.totalJobs, 0, 'totalJobs must not be modified by worker');
  });

  // TEST 20: Worker attempts to change averageRating
  it('TEST 20: Worker attempts to change averageRating -> Ignored / remains 0.0 (200)', async () => {
    await request(app)
      .post('/api/workers/profile')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ bio: 'Worker 1', experienceYears: 3, hourlyRate: 300 });

    const res = await request(app)
      .patch('/api/workers/me')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ averageRating: 5.0 });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.averageRating, 0.0, 'averageRating must not be modified by worker');
  });
});
