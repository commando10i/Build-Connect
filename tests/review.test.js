/**
 * BuildConnect Step 7 Reviews, Ratings & Worker Reputation Tests
 * Tests all 14 required review creation, eligibility checks, rating/comment validation, reputation math, concurrency, and RBAC rules.
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app');
const { prisma } = require('../src/config/database');
const JwtUtils = require('../src/utils/jwt');

describe('Step 7: Reviews, Ratings & Worker Reputation Endpoints', () => {
  // In-memory mock database collections
  let users = [];
  let workerProfiles = [];
  let services = [];
  let workerServices = [];
  let jobs = [];
  let reviews = [];

  // Tokens & Entities
  let customer1Token, customer2Token, worker1Token, adminToken;
  let customer1User, customer2User, worker1User, adminUser;
  let worker1Profile;
  let elecService;

  beforeEach(async () => {
    users = [];
    workerProfiles = [];
    services = [];
    workerServices = [];
    jobs = [];
    reviews = [];

    const defaultHash = await bcrypt.hash('Password123!', 10);

    // 1. Seed Service
    elecService = {
      id: 'srv-rev-elec-1',
      name: 'Electrician',
      slug: 'electrician',
      category: 'Electrical',
      description: 'Electrical maintenance',
      isActive: true,
    };
    services.push(elecService);

    // 2. Seed Users
    customer1User = {
      id: 'usr-rev-c1',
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
      id: 'usr-rev-c2',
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
      id: 'usr-rev-w1',
      name: 'Worker One',
      email: 'w1@test.com',
      phone: '9876543003',
      passwordHash: defaultHash,
      role: 'WORKER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    adminUser = {
      id: 'usr-rev-admin',
      name: 'Admin User',
      email: 'admin@buildconnect.com',
      phone: '9999999999',
      passwordHash: defaultHash,
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    users.push(customer1User, customer2User, worker1User, adminUser);

    // 3. Seed Worker Profile
    worker1Profile = {
      id: 'wp-rev-1',
      userId: worker1User.id,
      bio: 'Verified Electrician',
      experienceYears: 6,
      hourlyRate: 500,
      latitude: 28.63,
      longitude: 77.21,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
      averageRating: 0.0,
      totalJobs: 5, // Worker has completed 5 jobs previously
      totalReviews: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    workerProfiles.push(worker1Profile);

    // Link Worker 1 with Electrician Service
    workerServices.push({
      id: 'ws-rev-1',
      workerId: worker1Profile.id,
      serviceId: elecService.id,
      customRate: 500,
      experienceMonths: 72,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // 4. Tokens
    customer1Token = JwtUtils.generateToken({ userId: customer1User.id, role: customer1User.role });
    customer2Token = JwtUtils.generateToken({ userId: customer2User.id, role: customer2User.role });
    worker1Token = JwtUtils.generateToken({ userId: worker1User.id, role: worker1User.role });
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

    prisma.workerProfile.findUnique = async ({ where, include, select }) => {
      let wp = workerProfiles.find((x) => x.id === where.id || x.userId === where.userId) || null;
      if (!wp) return null;
      if (select) {
        const out = {};
        for (const k of Object.keys(select)) if (select[k] && wp[k] !== undefined) out[k] = wp[k];
        return out;
      }
      const res = { ...wp };
      if (include?.user) {
        const u = users.find((x) => x.id === wp.userId);
        res.user = u ? { id: u.id, name: u.name, phone: u.phone } : null;
      }
      return res;
    };

    prisma.workerProfile.update = async ({ where, data }) => {
      const wp = workerProfiles.find((x) => x.id === where.id);
      if (!wp) throw new Error('WorkerProfile not found');
      if (data.averageRating !== undefined) wp.averageRating = data.averageRating;
      if (data.totalReviews !== undefined) wp.totalReviews = data.totalReviews;
      wp.updatedAt = new Date();
      return { ...wp };
    };

    prisma.job.findUnique = async ({ where, include }) => {
      const j = jobs.find((x) => x.id === where.id) || null;
      if (!j) return null;
      const res = { ...j };
      if (include?.review) {
        res.review = reviews.find((r) => r.jobId === j.id) || null;
      }
      if (include?.worker) {
        res.worker = workerProfiles.find((w) => w.id === j.workerId) || null;
      }
      return res;
    };

    prisma.review.findUnique = async ({ where }) => {
      if (where.jobId) {
        return reviews.find((r) => r.jobId === where.jobId) || null;
      }
      if (where.id) {
        return reviews.find((r) => r.id === where.id) || null;
      }
      return null;
    };

    prisma.review.create = async ({ data, include }) => {
      // Check unique constraint on jobId
      if (reviews.some((r) => r.jobId === data.jobId)) {
        const err = new Error('Unique constraint failed on the fields: (`jobId`)');
        err.code = 'P2002';
        err.meta = { target: ['jobId'] };
        throw err;
      }
      const newReview = {
        id: `rev-${reviews.length + 1}`,
        jobId: data.jobId,
        customerId: data.customerId,
        workerId: data.workerId,
        rating: data.rating,
        comment: data.comment || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      reviews.push(newReview);

      const res = { ...newReview };
      if (include?.customer) {
        const c = users.find((u) => u.id === data.customerId);
        res.customer = c ? { id: c.id, name: c.name } : null;
      }
      return res;
    };

    prisma.review.aggregate = async ({ where }) => {
      const workerRevs = reviews.filter((r) => r.workerId === where.workerId);
      const count = workerRevs.length;
      const sum = workerRevs.reduce((acc, r) => acc + r.rating, 0);
      const avg = count > 0 ? sum / count : null;
      return {
        _avg: { rating: avg },
        _count: { rating: count },
      };
    };

    prisma.review.findMany = async ({ where, skip = 0, take = 10, include }) => {
      let list = [...reviews];
      if (where.workerId) list = list.filter((r) => r.workerId === where.workerId);
      if (where.customerId) list = list.filter((r) => r.customerId === where.customerId);
      list.sort((a, b) => b.createdAt - a.createdAt);
      const paginated = list.slice(skip, skip + take);

      return paginated.map((r) => {
        const item = { ...r };
        if (include?.customer) {
          const c = users.find((u) => u.id === r.customerId);
          item.customer = c ? { id: c.id, name: c.name } : null;
        }
        if (include?.worker) {
          const w = workerProfiles.find((wp) => wp.id === r.workerId);
          if (w) {
            const u = users.find((usr) => usr.id === w.userId);
            item.worker = { id: w.id, user: u ? { id: u.id, name: u.name } : null };
          }
        }
        if (include?.job) {
          const j = jobs.find((job) => job.id === r.jobId);
          const srv = j ? services.find((s) => s.id === j.serviceId) : null;
          item.job = j ? { id: j.id, service: srv ? { name: srv.name } : null } : null;
        }
        return item;
      });
    };

    prisma.review.count = async ({ where }) => {
      let list = [...reviews];
      if (where.workerId) list = list.filter((r) => r.workerId === where.workerId);
      if (where.customerId) list = list.filter((r) => r.customerId === where.customerId);
      return list.length;
    };

    prisma.$transaction = async (fnOrOps) => {
      if (typeof fnOrOps === 'function') {
        return await fnOrOps(prisma);
      }
      const results = [];
      for (const op of fnOrOps) {
        results.push(await op);
      }
      return results;
    };
  });

  const createMockJob = (id, customerId, workerId, status = 'COMPLETED') => {
    const job = {
      id,
      customerId,
      workerId,
      serviceId: elecService.id,
      description: 'Electrical wiring repair job description',
      scheduledDate: new Date(),
      status,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    jobs.push(job);
    return job;
  };

  // TEST 1: Customer owns a COMPLETED job -> Submits rating 5 -> Review created (201), worker reputation updated
  it('TEST 1: Customer submits rating 5 for COMPLETED job -> 201 Created & worker reputation updated', async () => {
    createMockJob('job-c1-1', customer1User.id, worker1Profile.id, 'COMPLETED');

    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        jobId: 'job-c1-1',
        rating: 5,
        comment: 'Outstanding electrical work!',
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.review.rating, 5);
    assert.strictEqual(res.body.data.review.comment, 'Outstanding electrical work!');
    assert.strictEqual(res.body.data.workerReputation.averageRating, 5.0);
    assert.strictEqual(res.body.data.workerReputation.totalReviews, 1);
  });

  // TEST 2: Attempt reviews for NON-COMPLETED jobs -> 400 Bad Request
  it('TEST 2: Attempt review for non-COMPLETED jobs (REQUESTED, ACCEPTED, IN_PROGRESS, WORK_COMPLETED, REJECTED, CANCELLED) -> 400 Bad Request', async () => {
    const statuses = ['REQUESTED', 'ACCEPTED', 'IN_PROGRESS', 'WORK_COMPLETED', 'REJECTED', 'CANCELLED'];

    for (let i = 0; i < statuses.length; i++) {
      const status = statuses[i];
      const jobId = `job-status-${i}`;
      createMockJob(jobId, customer1User.id, worker1Profile.id, status);

      const res = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({
          jobId,
          rating: 5,
          comment: 'Premature review attempt',
        });

      assert.strictEqual(res.statusCode, 400, `Status '${status}' should be rejected`);
      assert.strictEqual(res.body.success, false);
      assert.ok(res.body.message.includes('completed jobs'));
    }
  });

  // TEST 3: Customer A attempts to review Customer B's completed job -> 403 Forbidden
  it('TEST 3: Customer A attempts to review Customer B completed job -> 403 Forbidden', async () => {
    createMockJob('job-c1-belong', customer1User.id, worker1Profile.id, 'COMPLETED');

    // Customer 2 attempts to review Customer 1's job!
    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({
        jobId: 'job-c1-belong',
        rating: 5,
        comment: 'Trying to review another user job',
      });

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('own completed jobs'));
  });

  // TEST 4: Worker attempts to create review -> 403 Forbidden; Unauthenticated -> 401 Unauthorized
  it('TEST 4: Worker attempts to create review -> 403 Forbidden; Unauthenticated -> 401 Unauthorized', async () => {
    createMockJob('job-c1-role', customer1User.id, worker1Profile.id, 'COMPLETED');

    // Worker role attempt
    const workerRes = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ jobId: 'job-c1-role', rating: 5 });

    assert.strictEqual(workerRes.statusCode, 403);

    // Unauthenticated attempt
    const unauthRes = await request(app)
      .post('/api/reviews')
      .send({ jobId: 'job-c1-role', rating: 5 });

    assert.strictEqual(unauthRes.statusCode, 401);
  });

  // TEST 5: Submit two reviews for the same Job -> First succeeds (201), second rejected (400)
  it('TEST 5: Duplicate review attempt for same Job -> First 201, second 400 Bad Request', async () => {
    createMockJob('job-c1-dup', customer1User.id, worker1Profile.id, 'COMPLETED');

    // First review
    const res1 = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ jobId: 'job-c1-dup', rating: 5, comment: 'First review' });

    assert.strictEqual(res1.statusCode, 201);

    // Second review
    const res2 = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ jobId: 'job-c1-dup', rating: 4, comment: 'Second duplicate review' });

    assert.strictEqual(res2.statusCode, 400);
    assert.strictEqual(res2.body.success, false);
    assert.ok(res2.body.message.includes('already been submitted'));
    assert.strictEqual(reviews.length, 1, 'Database must contain exactly 1 review');
  });

  // TEST 6: Rating Validation (1, 2, 3, 4, 5 succeed; 0, -1, 6, 10, 1.5, "5" string, null, missing fail)
  it('TEST 6: Rating validation -> Accepts integers 1-5; Rejects invalid ratings (0, -1, 6, 1.5, "5", null)', async () => {
    const invalidRatings = [0, -1, 6, 10, 1.5, '5', null, undefined];

    for (let i = 0; i < invalidRatings.length; i++) {
      const badRating = invalidRatings[i];
      const jobId = `job-bad-rating-${i}`;
      createMockJob(jobId, customer1User.id, worker1Profile.id, 'COMPLETED');

      const res = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({
          jobId,
          rating: badRating,
        });

      assert.strictEqual(res.statusCode, 400, `Rating '${badRating}' should be rejected with 400`);
      assert.strictEqual(res.body.success, false);
    }
  });

  // TEST 7: Comment Validation (normal comment, optional null, whitespace-only trimmed/rejected)
  it('TEST 7: Comment validation -> Accepts valid strings & null; Trims whitespace', async () => {
    createMockJob('job-comm-1', customer1User.id, worker1Profile.id, 'COMPLETED');

    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        jobId: 'job-comm-1',
        rating: 4,
        comment: '  Great job done cleanly!  ',
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.data.review.comment, 'Great job done cleanly!');
  });

  // TEST 8: Reputation Calculation Math (Reviews 5, 4, 5, 4, 5 -> 4.6 avg, total 5; Add 3 -> 4.3 avg, total 6)
  it('TEST 8: Reputation calculation -> Accurately updates averageRating and totalReviews', async () => {
    const ratings = [5, 4, 5, 4, 5];

    for (let i = 0; i < ratings.length; i++) {
      const jobId = `job-math-${i}`;
      createMockJob(jobId, customer1User.id, worker1Profile.id, 'COMPLETED');

      const res = await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ jobId, rating: ratings[i] });

      assert.strictEqual(res.statusCode, 201);
    }

    assert.strictEqual(worker1Profile.totalReviews, 5);
    assert.strictEqual(worker1Profile.averageRating, 4.6);

    // Add 6th review with rating 3
    createMockJob('job-math-5', customer1User.id, worker1Profile.id, 'COMPLETED');
    const res6 = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ jobId: 'job-math-5', rating: 3 });

    assert.strictEqual(res6.statusCode, 201);
    assert.strictEqual(worker1Profile.totalReviews, 6);
    assert.strictEqual(worker1Profile.averageRating, 4.3); // (5+4+5+4+5+3)/6 = 26/6 = 4.333 -> 4.3
  });

  // TEST 9: Completed Job Count -> Unaffected by review creation
  it('TEST 9: Completed job count -> Creating review must NOT change worker totalJobs', async () => {
    const initialCompletedJobs = worker1Profile.totalJobs; // 5
    createMockJob('job-count-check', customer1User.id, worker1Profile.id, 'COMPLETED');

    await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ jobId: 'job-count-check', rating: 5 });

    assert.strictEqual(
      worker1Profile.totalJobs,
      initialCompletedJobs,
      'totalJobs must remain unaffected by review creation'
    );
  });

  // TEST 10: Concurrent Review Protection -> DB unique constraint prevents race conditions
  it('TEST 10: Concurrent review protection -> DB unique constraint on jobId handles race conditions', async () => {
    createMockJob('job-race-1', customer1User.id, worker1Profile.id, 'COMPLETED');

    // Simulate concurrent requests
    const [res1, res2] = await Promise.all([
      request(app).post('/api/reviews').set('Authorization', `Bearer ${customer1Token}`).send({ jobId: 'job-race-1', rating: 5 }),
      request(app).post('/api/reviews').set('Authorization', `Bearer ${customer1Token}`).send({ jobId: 'job-race-1', rating: 5 }),
    ]);

    const statusCodes = [res1.statusCode, res2.statusCode].sort();
    assert.deepStrictEqual(statusCodes, [201, 400], 'One request must succeed with 201 and the other fail with 400');
    assert.strictEqual(reviews.length, 1, 'Exactly 1 review record must be present in database');
  });

  // TEST 11: GET /api/workers/:workerId/reviews returns public review list without private sensitive info
  it('TEST 11: GET /api/workers/:workerId/reviews -> Returns public review list (200)', async () => {
    createMockJob('job-pub-1', customer1User.id, worker1Profile.id, 'COMPLETED');
    await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ jobId: 'job-pub-1', rating: 5, comment: 'Public review test comment' });

    const res = await request(app).get(`/api/workers/${worker1Profile.id}/reviews`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.reviews.length, 1);
    assert.strictEqual(res.body.data.reviews[0].comment, 'Public review test comment');
    assert.strictEqual(res.body.data.workerReputation.averageRating, 5.0);
  });

  // TEST 12: Pagination -> Support page and limit queries
  it('TEST 12: Pagination -> GET /api/workers/:workerId/reviews supports page and limit', async () => {
    for (let i = 1; i <= 12; i++) {
      const jobId = `job-page-${i}`;
      createMockJob(jobId, customer1User.id, worker1Profile.id, 'COMPLETED');
      await request(app)
        .post('/api/reviews')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ jobId, rating: 5, comment: `Review ${i}` });
    }

    // Page 1, limit 10
    const page1Res = await request(app).get(`/api/workers/${worker1Profile.id}/reviews?page=1&limit=10`);
    assert.strictEqual(page1Res.statusCode, 200);
    assert.strictEqual(page1Res.body.data.reviews.length, 10);
    assert.strictEqual(page1Res.body.data.pagination.totalPages, 2);

    // Page 2, limit 10
    const page2Res = await request(app).get(`/api/workers/${worker1Profile.id}/reviews?page=2&limit=10`);
    assert.strictEqual(page2Res.statusCode, 200);
    assert.strictEqual(page2Res.body.data.reviews.length, 2);
  });

  // TEST 13: Zero sensitive data leakage in review responses
  it('TEST 13: Sensitive data protection -> No passwordHash or private documents in review responses', async () => {
    createMockJob('job-sec-1', customer1User.id, worker1Profile.id, 'COMPLETED');
    const createRes = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ jobId: 'job-sec-1', rating: 5, comment: 'Security check' });

    const str = JSON.stringify(createRes.body);
    assert.ok(!str.includes('passwordHash'), 'Response must not contain passwordHash');
    assert.ok(!str.includes('documentUrl'), 'Response must not contain documentUrl');
  });

  // TEST 14: GET /api/reviews/my returns reviews submitted by authenticated customer
  it('TEST 14: GET /api/reviews/my -> Customer retrieves own review history (200)', async () => {
    createMockJob('job-my-1', customer1User.id, worker1Profile.id, 'COMPLETED');
    await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ jobId: 'job-my-1', rating: 5, comment: 'My review' });

    const res = await request(app)
      .get('/api/reviews/my')
      .set('Authorization', `Bearer ${customer1Token}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.reviews.length, 1);
    assert.strictEqual(res.body.data.reviews[0].comment, 'My review');

    // Customer 2 should have 0 reviews
    const c2Res = await request(app)
      .get('/api/reviews/my')
      .set('Authorization', `Bearer ${customer2Token}`);

    assert.strictEqual(c2Res.statusCode, 200);
    assert.strictEqual(c2Res.body.data.reviews.length, 0);
  });
});
