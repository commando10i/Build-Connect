/**
 * BuildConnect Step 6 Booking / Hiring + Job Lifecycle Tests
 * Tests all 24 required booking creation, state machine transitions, double-booking prevention, totalJobs increments, and ownership security rules.
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app');
const { prisma } = require('../src/config/database');
const JwtUtils = require('../src/utils/jwt');

describe('Step 6: Booking / Hiring + Job Lifecycle Endpoints', () => {
  // In-memory mock database collections
  let users = [];
  let workerProfiles = [];
  let services = [];
  let workerServices = [];
  let jobs = [];

  // Helper tokens
  let customer1Token, customer2Token, worker1Token, worker2Token, adminToken;
  let customer1User, customer2User, worker1User, worker2User, adminUser;
  let worker1Profile, worker2Profile;
  let elecService, plumbService;

  const getFutureDate = (offsetDays = 1) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };

  beforeEach(async () => {
    users = [];
    workerProfiles = [];
    services = [];
    workerServices = [];
    jobs = [];

    const defaultHash = await bcrypt.hash('Password123!', 10);

    // 1. Seed Services
    elecService = {
      id: 'srv-job-elec-1',
      name: 'Electrician',
      slug: 'electrician',
      category: 'Electrical',
      description: 'Electrical maintenance',
      isActive: true,
    };
    plumbService = {
      id: 'srv-job-plumb-2',
      name: 'Plumber',
      slug: 'plumber',
      category: 'Plumbing',
      description: 'Plumbing maintenance',
      isActive: true,
    };
    services.push(elecService, plumbService);

    // 2. Seed Users
    customer1User = {
      id: 'usr-c1',
      name: 'Customer One',
      email: 'c1@test.com',
      phone: '9876543001',
      passwordHash: defaultHash,
      role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    customer2User = {
      id: 'usr-c2',
      name: 'Customer Two',
      email: 'c2@test.com',
      phone: '9876543002',
      passwordHash: defaultHash,
      role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    worker1User = {
      id: 'usr-w1',
      name: 'Worker One',
      email: 'w1@test.com',
      phone: '9876543003',
      passwordHash: defaultHash,
      role: 'WORKER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    worker2User = {
      id: 'usr-w2',
      name: 'Worker Two',
      email: 'w2@test.com',
      phone: '9876543004',
      passwordHash: defaultHash,
      role: 'WORKER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    adminUser = {
      id: 'usr-admin',
      name: 'Admin User',
      email: 'admin@buildconnect.com',
      phone: '9999999999',
      passwordHash: defaultHash,
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    users.push(customer1User, customer2User, worker1User, worker2User, adminUser);

    // 3. Seed Worker Profiles
    worker1Profile = {
      id: 'wp-1',
      userId: worker1User.id,
      bio: 'Verified Electrician',
      experienceYears: 6,
      hourlyRate: 500,
      latitude: 28.63,
      longitude: 77.21,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
      averageRating: 4.8,
      totalJobs: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    worker2Profile = {
      id: 'wp-2',
      userId: worker2User.id,
      bio: 'Unverified Worker',
      experienceYears: 2,
      hourlyRate: 300,
      latitude: 28.64,
      longitude: 77.22,
      verificationStatus: 'PENDING',
      availabilityStatus: 'AVAILABLE',
      averageRating: 0.0,
      totalJobs: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    workerProfiles.push(worker1Profile, worker2Profile);

    // Link Worker 1 with Electrician Service ONLY
    workerServices.push({
      id: 'ws-1-elec',
      workerId: worker1Profile.id,
      serviceId: elecService.id,
      customRate: 500,
      experienceMonths: 72,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // 4. Generate Tokens
    customer1Token = JwtUtils.generateToken({ userId: customer1User.id, role: customer1User.role });
    customer2Token = JwtUtils.generateToken({ userId: customer2User.id, role: customer2User.role });
    worker1Token = JwtUtils.generateToken({ userId: worker1User.id, role: worker1User.role });
    worker2Token = JwtUtils.generateToken({ userId: worker2User.id, role: worker2User.role });
    adminToken = JwtUtils.generateToken({ userId: adminUser.id, role: adminUser.role });

    // 5. Mock Prisma Methods
    prisma.user.findUnique = async ({ where, select }) => {
      let u = users.find((x) => x.id === where.id || x.email === where.email || x.phone === where.phone) || null;
      if (!u) return null;
      if (select) {
        const out = {};
        for (const k of Object.keys(select)) if (select[k] && u[k] !== undefined) out[k] = u[k];
        return out;
      }
      return { ...u };
    };

    prisma.service.findUnique = async ({ where }) => {
      return services.find((s) => s.id === where.id || s.slug === where.slug) || null;
    };

    prisma.workerService.findUnique = async ({ where }) => {
      if (where.workerId_serviceId) {
        return (
          workerServices.find(
            (ws) => ws.workerId === where.workerId_serviceId.workerId && ws.serviceId === where.workerId_serviceId.serviceId
          ) || null
        );
      }
      return null;
    };

    prisma.workerProfile.findFirst = async ({ where, include }) => {
      let wp = null;
      if (where.OR) {
        for (const cond of where.OR) {
          if (cond.id) wp = workerProfiles.find((x) => x.id === cond.id) || wp;
          if (cond.userId) wp = workerProfiles.find((x) => x.userId === cond.userId) || wp;
        }
      } else if (where.id) {
        wp = workerProfiles.find((x) => x.id === where.id) || null;
      }
      if (!wp) return null;
      const res = { ...wp };
      if (include?.user) {
        const u = users.find((x) => x.id === wp.userId);
        res.user = u ? { ...u } : null;
      }
      if (include?.services) {
        res.services = workerServices.filter((ws) => ws.workerId === wp.id);
      }
      return res;
    };

    prisma.workerProfile.findUnique = async ({ where, include }) => {
      let wp = null;
      if (where.id) wp = workerProfiles.find((x) => x.id === where.id) || null;
      if (where.userId) wp = workerProfiles.find((x) => x.userId === where.userId) || null;
      if (!wp) return null;
      const res = { ...wp };
      if (include?.user) {
        const u = users.find((x) => x.id === wp.userId);
        res.user = u ? { ...u } : null;
      }
      return res;
    };

    prisma.workerProfile.update = async ({ where, data }) => {
      const wp = workerProfiles.find((x) => x.id === where.id);
      if (!wp) throw new Error('WorkerProfile not found');
      if (data.totalJobs?.increment) {
        wp.totalJobs += data.totalJobs.increment;
      }
      wp.updatedAt = new Date();
      return { ...wp };
    };

    prisma.job.create = async ({ data, include }) => {
      const id = `job-${jobs.length + 1}`;
      const newJob = {
        id,
        customerId: data.customerId,
        workerId: data.workerId,
        serviceId: data.serviceId,
        description: data.description,
        address: data.address || null,
        latitude: data.latitude || null,
        longitude: data.longitude || null,
        scheduledDate: new Date(data.scheduledDate),
        scheduledTime: data.scheduledTime || null,
        estimatedPrice: data.estimatedPrice || null,
        finalPrice: data.finalPrice || null,
        requiresMaterials: data.requiresMaterials !== undefined ? data.requiresMaterials : false,
        materialNotes: data.materialNotes || null,
        materialCost: data.materialCost || null,
        materialBillUrl: data.materialBillUrl || null,
        materialBillNotes: data.materialBillNotes || null,
        status: data.status || 'REQUESTED',
        acceptedAt: null,
        startedAt: null,
        workCompletedAt: null,
        completedAt: null,
        cancelledAt: null,
        rejectionReason: null,
        cancellationReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      jobs.push(newJob);
      return formatJobResponse(newJob, include);
    };

    prisma.job.findFirst = async ({ where }) => {
      return (
        jobs.find((j) => {
          if (where.workerId && j.workerId !== where.workerId) return false;
          if (where.scheduledDate && j.scheduledDate.toISOString().slice(0, 10) !== new Date(where.scheduledDate).toISOString().slice(0, 10)) return false;
          if (where.scheduledTime && j.scheduledTime !== where.scheduledTime) return false;
          if (where.status?.in && !where.status.in.includes(j.status)) return false;
          return true;
        }) || null
      );
    };

    prisma.job.findUnique = async ({ where, include }) => {
      const j = jobs.find((x) => x.id === where.id) || null;
      if (!j) return null;
      return formatJobResponse(j, include);
    };

    prisma.job.findMany = async ({ where, include }) => {
      let list = [...jobs];
      if (where.customerId) list = list.filter((j) => j.customerId === where.customerId);
      if (where.workerId) list = list.filter((j) => j.workerId === where.workerId);
      if (where.status) list = list.filter((j) => j.status === where.status);
      return list.map((j) => formatJobResponse(j, include));
    };

    prisma.job.update = async ({ where, data, include }) => {
      const j = jobs.find((x) => x.id === where.id);
      if (!j) throw new Error('Job not found');
      Object.assign(j, data);
      j.updatedAt = new Date();
      return formatJobResponse(j, include);
    };

    prisma.notification.create = async ({ data }) => {
      return { id: 'notif-mock', ...data, createdAt: new Date() };
    };

    prisma.$transaction = async (ops) => {
      const results = [];
      for (const op of ops) {
        results.push(await op);
      }
      return results;
    };
  });

  const formatJobResponse = (j, include) => {
    const res = { ...j };
    if (include?.customer) {
      const c = users.find((x) => x.id === j.customerId);
      res.customer = c ? { id: c.id, name: c.name, email: c.email, phone: c.phone } : null;
    }
    if (include?.worker) {
      const wp = workerProfiles.find((x) => x.id === j.workerId);
      if (wp) {
        const u = users.find((x) => x.id === wp.userId);
        res.worker = { ...wp, user: u ? { id: u.id, name: u.name, phone: u.phone } : null };
      } else {
        res.worker = null;
      }
    }
    if (include?.service) {
      res.service = services.find((s) => s.id === j.serviceId) || null;
    }
    return res;
  };

  // TEST 1: Customer creates job for verified worker providing service -> REQUESTED
  it('TEST 1: Customer creates job for verified worker providing service -> REQUESTED (201)', async () => {
    const res = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Need electrical repair for living room switches.',
        scheduledDate: getFutureDate(1),
        scheduledTime: '10:00 - 12:00',
        address: '123 Park Street, New Delhi',
        estimatedPrice: 500,
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.status, 'REQUESTED');
    assert.strictEqual(res.body.data.workerId, worker1Profile.id);
  });

  // TEST 2: Customer tries to book unverified worker -> 400 Bad Request
  it('TEST 2: Customer tries to book unverified worker -> 400 Bad Request', async () => {
    const res = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker2Profile.id,
        serviceId: elecService.id,
        description: 'Need repair work for switches',
        scheduledDate: getFutureDate(2),
        scheduledTime: '10:00 - 12:00',
      });

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('not verified'));
  });

  // TEST 3: Worker does not provide selected service -> 400 Bad Request
  it('TEST 3: Worker does not provide selected service -> 400 Bad Request', async () => {
    const res = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: plumbService.id, // Worker 1 only has Electrician!
        description: 'Need plumbing repair work',
        scheduledDate: getFutureDate(3),
        scheduledTime: '10:00 - 12:00',
      });

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('does not provide'));
  });

  // TEST 4: Worker accepts pending job -> ACCEPTED
  it('TEST 4: Worker accepts pending job -> Status ACCEPTED (200)', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(4),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;

    const acceptRes = await request(app)
      .patch(`/api/jobs/${jobId}/accept`)
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(acceptRes.statusCode, 200);
    assert.strictEqual(acceptRes.body.data.status, 'ACCEPTED');
    assert.ok(acceptRes.body.data.acceptedAt !== null);
  });

  // TEST 5: Worker attempts to accept another worker's job -> 403 Forbidden
  it('TEST 5: Worker attempts to accept another worker job -> 403 Forbidden', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(5),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;

    // Worker 2 attempts to accept Worker 1's job!
    const res = await request(app)
      .patch(`/api/jobs/${jobId}/accept`)
      .set('Authorization', `Bearer ${worker2Token}`);

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 6: Worker rejects pending job -> REJECTED
  it('TEST 6: Worker rejects pending job -> Status REJECTED (200)', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(6),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;

    const rejectRes = await request(app)
      .patch(`/api/jobs/${jobId}/reject`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ reason: 'Fully booked on this date' });

    assert.strictEqual(rejectRes.statusCode, 200);
    assert.strictEqual(rejectRes.body.data.status, 'REJECTED');
    assert.strictEqual(rejectRes.body.data.rejectionReason, 'Fully booked on this date');
  });

  // TEST 7: Worker starts accepted job -> IN_PROGRESS
  it('TEST 7: Worker starts accepted job -> Status IN_PROGRESS (200)', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(7),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;
    await request(app).patch(`/api/jobs/${jobId}/accept`).set('Authorization', `Bearer ${worker1Token}`);

    const startRes = await request(app)
      .patch(`/api/jobs/${jobId}/start`)
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(startRes.statusCode, 200);
    assert.strictEqual(startRes.body.data.status, 'IN_PROGRESS');
    assert.ok(startRes.body.data.startedAt !== null);
  });

  // TEST 8: Worker attempts to start REQUESTED job -> 400 Bad Request
  it('TEST 8: Worker attempts to start REQUESTED job -> 400 Bad Request', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(8),
        scheduledTime: '10:00 - 12:00',
      });

    assert.strictEqual(createRes.statusCode, 201);
    const jobId = createRes.body.data.id;

    // Start directly from REQUESTED without accepting!
    const res = await request(app)
      .patch(`/api/jobs/${jobId}/start`)
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('ACCEPTED state'));
  });

  // TEST 9: Worker marks IN_PROGRESS job as work completed -> WORK_COMPLETED
  it('TEST 9: Worker marks IN_PROGRESS job as work completed -> WORK_COMPLETED (200)', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(9),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;
    await request(app).patch(`/api/jobs/${jobId}/accept`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/start`).set('Authorization', `Bearer ${worker1Token}`);

    const completeRes = await request(app)
      .patch(`/api/jobs/${jobId}/complete`)
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(completeRes.statusCode, 200);
    assert.strictEqual(completeRes.body.data.status, 'WORK_COMPLETED');
    assert.ok(completeRes.body.data.workCompletedAt !== null);
  });

  // TEST 10: Customer confirms completion -> Status COMPLETED
  it('TEST 10: Customer confirms completion -> Status COMPLETED & increments totalJobs (200)', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(10),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;
    await request(app).patch(`/api/jobs/${jobId}/accept`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/start`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/complete`).set('Authorization', `Bearer ${worker1Token}`);

    const confirmRes = await request(app)
      .patch(`/api/jobs/${jobId}/confirm-completion`)
      .set('Authorization', `Bearer ${customer1Token}`);

    assert.strictEqual(confirmRes.statusCode, 200);
    assert.strictEqual(confirmRes.body.data.status, 'COMPLETED');
    assert.ok(confirmRes.body.data.completedAt !== null);

    // Verify WorkerProfile.totalJobs was incremented!
    assert.strictEqual(worker1Profile.totalJobs, 1, 'Worker totalJobs must be incremented to 1');
  });

  // TEST 11: Customer tries to confirm another customer's job -> 403 Forbidden
  it('TEST 11: Customer tries to confirm another customer job -> 403 Forbidden', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(11),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;
    await request(app).patch(`/api/jobs/${jobId}/accept`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/start`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/complete`).set('Authorization', `Bearer ${worker1Token}`);

    // Customer 2 attempts to confirm Customer 1's job!
    const res = await request(app)
      .patch(`/api/jobs/${jobId}/confirm-completion`)
      .set('Authorization', `Bearer ${customer2Token}`);

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 12: Worker tries to confirm completion -> 403 Forbidden
  it('TEST 12: Worker tries to confirm completion -> 403 Forbidden', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(12),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;

    // Worker calls customer-only confirm completion endpoint!
    const res = await request(app)
      .patch(`/api/jobs/${jobId}/confirm-completion`)
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(res.statusCode, 403);
  });

  // TEST 13: Customer cancels REQUESTED job -> CANCELLED
  it('TEST 13: Customer cancels REQUESTED job -> Status CANCELLED (200)', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(13),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;

    const cancelRes = await request(app)
      .patch(`/api/jobs/${jobId}/cancel`)
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ reason: 'Plans changed' });

    assert.strictEqual(cancelRes.statusCode, 200);
    assert.strictEqual(cancelRes.body.data.status, 'CANCELLED');
    assert.strictEqual(cancelRes.body.data.cancellationReason, 'Plans changed');
  });

  // TEST 14: Completed job cancellation attempt -> 400 Bad Request
  it('TEST 14: Completed job cancellation attempt -> 400 Bad Request', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(14),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;
    await request(app).patch(`/api/jobs/${jobId}/accept`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/start`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/complete`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/confirm-completion`).set('Authorization', `Bearer ${customer1Token}`);

    // Attempt to cancel COMPLETED job!
    const res = await request(app)
      .patch(`/api/jobs/${jobId}/cancel`)
      .set('Authorization', `Bearer ${customer1Token}`);

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 15: Invalid status transition (REQUESTED -> COMPLETED) -> 400 Bad Request
  it('TEST 15: Invalid status transition (REQUESTED -> COMPLETED) -> 400 Bad Request', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(15),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;

    // Confirm completion directly from REQUESTED state!
    const res = await request(app)
      .patch(`/api/jobs/${jobId}/confirm-completion`)
      .set('Authorization', `Bearer ${customer1Token}`);

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 16: Customer sees only their jobs
  it('TEST 16: Customer sees only their own jobs (200)', async () => {
    // Customer 1 creates job
    await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Customer 1 Job unique description',
        scheduledDate: getFutureDate(16),
        scheduledTime: '10:00 - 12:00',
      });

    const res = await request(app)
      .get('/api/jobs/customer')
      .set('Authorization', `Bearer ${customer1Token}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.length, 1);
    assert.strictEqual(res.body.data[0].description, 'Customer 1 Job unique description');

    // Customer 2 list should be empty!
    const c2Res = await request(app)
      .get('/api/jobs/customer')
      .set('Authorization', `Bearer ${customer2Token}`);

    assert.strictEqual(c2Res.statusCode, 200);
    assert.strictEqual(c2Res.body.data.length, 0);
  });

  // TEST 17: Worker sees only assigned jobs
  it('TEST 17: Worker sees only assigned jobs (200)', async () => {
    await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Assigned to Worker 1 unique description',
        scheduledDate: getFutureDate(17),
        scheduledTime: '10:00 - 12:00',
      });

    const w1Res = await request(app)
      .get('/api/jobs/worker')
      .set('Authorization', `Bearer ${worker1Token}`);

    assert.strictEqual(w1Res.statusCode, 200);
    assert.strictEqual(w1Res.body.data.length, 1);

    const w2Res = await request(app)
      .get('/api/jobs/worker')
      .set('Authorization', `Bearer ${worker2Token}`);

    assert.strictEqual(w2Res.statusCode, 200);
    assert.strictEqual(w2Res.body.data.length, 0);
  });

  // TEST 18: Unauthorized user attempts to view job -> 403 Forbidden
  it('TEST 18: Unauthorized user attempts to view job -> 403 Forbidden', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Customer 1 Job private details',
        scheduledDate: getFutureDate(18),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;

    // Customer 2 tries to view Customer 1's job details!
    const res = await request(app)
      .get(`/api/jobs/${jobId}`)
      .set('Authorization', `Bearer ${customer2Token}`);

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 19: Unauthenticated request -> 401 Unauthorized
  it('TEST 19: Unauthenticated request -> 401 Unauthorized', async () => {
    const res = await request(app).get('/api/jobs/customer');

    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 20: Overlapping bookings -> 409 Conflict
  it('TEST 20: Overlapping bookings -> 409 Conflict', async () => {
    const dateStr = getFutureDate(20);

    // Customer 1 books Worker 1 for 10:00 - 12:00
    await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'First booking on date 20',
        scheduledDate: dateStr,
        scheduledTime: '10:00 - 12:00',
      });

    // Customer 2 attempts same worker, date, and time slot!
    const conflictRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Conflicting booking on date 20',
        scheduledDate: dateStr,
        scheduledTime: '10:00 - 12:00',
      });

    assert.strictEqual(conflictRes.statusCode, 409);
    assert.strictEqual(conflictRes.body.success, false);
    assert.ok(conflictRes.body.message.includes('booking conflict'));
  });

  // TEST 21: Worker totalJobs before completion -> Unchanged (0)
  it('TEST 21: Worker totalJobs before completion -> Unchanged (0)', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(21),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;
    await request(app).patch(`/api/jobs/${jobId}/accept`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/start`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/complete`).set('Authorization', `Bearer ${worker1Token}`);

    // Work is completed, but customer has NOT yet confirmed!
    assert.strictEqual(worker1Profile.totalJobs, 0, 'totalJobs must remain 0 prior to customer confirmation');
  });

  // TEST 22: Worker totalJobs after final completion -> Incremented exactly once (1)
  it('TEST 22: Worker totalJobs after final completion -> Incremented exactly once (1)', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(22),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;
    await request(app).patch(`/api/jobs/${jobId}/accept`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/start`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/complete`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/confirm-completion`).set('Authorization', `Bearer ${customer1Token}`);

    assert.strictEqual(worker1Profile.totalJobs, 1, 'totalJobs must be incremented to 1 after customer confirmation');
  });

  // TEST 23: Repeated completion request -> 400 Bad Request
  it('TEST 23: Repeated completion request -> 400 Bad Request (Already completed)', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(23),
        scheduledTime: '10:00 - 12:00',
      });

    const jobId = createRes.body.data.id;
    await request(app).patch(`/api/jobs/${jobId}/accept`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/start`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/complete`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/confirm-completion`).set('Authorization', `Bearer ${customer1Token}`);

    // Repeat confirmation!
    const repeatRes = await request(app)
      .patch(`/api/jobs/${jobId}/confirm-completion`)
      .set('Authorization', `Bearer ${customer1Token}`);

    assert.strictEqual(repeatRes.statusCode, 400);
    assert.strictEqual(repeatRes.body.success, false);
    assert.ok(repeatRes.body.message.includes('already completed'));
  });

  // TEST 24: Sensitive information -> Not exposed in job responses
  it('TEST 24: Sensitive information -> passwordHash and private docs never returned', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Electrical repair work required',
        scheduledDate: getFutureDate(24),
        scheduledTime: '10:00 - 12:00',
      });

    const str = JSON.stringify(createRes.body);
    assert.ok(!str.includes('passwordHash'), 'Response must not contain passwordHash');
    assert.ok(!str.includes('documentUrl'), 'Response must not contain documentUrl');
  });

  // TEST 25: Material Provisioning & Transparent Bill Attachment
  it('TEST 25: Material Provisioning -> Worker attaches material bill and updates final price', async () => {
    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        workerId: worker1Profile.id,
        serviceId: elecService.id,
        description: 'Wiring job requiring copper wire and switches',
        scheduledDate: getFutureDate(25),
        scheduledTime: '10:00 - 12:00',
        estimatedPrice: 500,
        requiresMaterials: true,
        materialNotes: 'Please bring 10m 2.5sqmm copper wire and 2 switches',
      });

    assert.strictEqual(createRes.statusCode, 201);
    assert.strictEqual(createRes.body.data.requiresMaterials, true);
    assert.strictEqual(createRes.body.data.materialNotes, 'Please bring 10m 2.5sqmm copper wire and 2 switches');

    const jobId = createRes.body.data.id;
    await request(app).patch(`/api/jobs/${jobId}/accept`).set('Authorization', `Bearer ${worker1Token}`);
    await request(app).patch(`/api/jobs/${jobId}/start`).set('Authorization', `Bearer ${worker1Token}`);

    // Worker attaches material bill
    const billRes = await request(app)
      .patch(`/api/jobs/${jobId}/material-bill`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({
        materialCost: 350,
        materialBillUrl: 'https://buildconnect.storage/bills/receipt-101.jpg',
        materialBillNotes: '10m Havells copper wire (₹250) + 2 Anchor switches (₹100)',
      });

    assert.strictEqual(billRes.statusCode, 200);
    assert.strictEqual(billRes.body.data.materialCost, 350);
    assert.strictEqual(billRes.body.data.finalPrice, 850); // 500 + 350
    assert.strictEqual(billRes.body.data.materialBillUrl, 'https://buildconnect.storage/bills/receipt-101.jpg');
  });
});
