/**
 * BuildConnect Step 8 Dispute Management & Admin System Integration Tests
 * Tests dispute filings, access isolation, admin dispute resolution, user status updates, and platform analytics.
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app');
const { prisma } = require('../src/config/database');
const JwtUtils = require('../src/utils/jwt');

describe('Step 8: Dispute Management & Admin System Endpoints', () => {
  let users = [];
  let workerProfiles = [];
  let services = [];
  let jobs = [];
  let disputes = [];
  let notifications = [];

  let customerToken, workerToken, adminToken, thirdPartyToken;
  let customerUser, workerUser, adminUser, thirdPartyUser;
  let workerProfile;

  beforeEach(async () => {
    users = [];
    workerProfiles = [];
    services = [];
    jobs = [];
    disputes = [];
    notifications = [];

    const defaultHash = await bcrypt.hash('Password123!', 10);

    // Seed Users
    customerUser = { id: 'usr-disp-c1', name: 'Dispute Customer', email: 'disp_c@test.com', role: 'CUSTOMER', accountStatus: 'ACTIVE' };
    workerUser = { id: 'usr-disp-w1', name: 'Dispute Worker', email: 'disp_w@test.com', role: 'WORKER', accountStatus: 'ACTIVE' };
    adminUser = { id: 'usr-disp-admin', name: 'Dispute Admin', email: 'admin@buildconnect.com', role: 'ADMIN', accountStatus: 'ACTIVE' };
    thirdPartyUser = { id: 'usr-disp-3p', name: 'Third Party User', email: 'tp@test.com', role: 'CUSTOMER', accountStatus: 'ACTIVE' };
    users.push(customerUser, workerUser, adminUser, thirdPartyUser);

    workerProfile = { id: 'wp-disp-1', userId: workerUser.id, verificationStatus: 'VERIFIED', averageRating: 4.8, totalJobs: 10, totalReviews: 5 };
    workerProfiles.push(workerProfile);

    // Tokens
    customerToken = JwtUtils.generateToken({ userId: customerUser.id, role: customerUser.role });
    workerToken = JwtUtils.generateToken({ userId: workerUser.id, role: workerUser.role });
    adminToken = JwtUtils.generateToken({ userId: adminUser.id, role: adminUser.role });
    thirdPartyToken = JwtUtils.generateToken({ userId: thirdPartyUser.id, role: thirdPartyUser.role });

    // Seed Job
    jobs.push({
      id: 'job-disp-101',
      customerId: customerUser.id,
      workerId: workerProfile.id,
      serviceId: 'srv-1',
      status: 'IN_PROGRESS',
      createdAt: new Date(),
    });

    // Mock Prisma
    prisma.user.findUnique = async ({ where }) => users.find((u) => u.id === where.id) || null;
    prisma.user.findMany = async () => users;
    prisma.user.count = async (args = {}) => {
      const where = args.where;
      if (where?.role) return users.filter((u) => u.role === where.role).length;
      return users.length;
    };
    prisma.user.update = async ({ where, data }) => {
      const u = users.find((x) => x.id === where.id);
      if (u) Object.assign(u, data);
      return u;
    };

    prisma.workerProfile.findUnique = async ({ where }) => workerProfiles.find((w) => w.id === where.id || w.userId === where.userId) || null;
    prisma.workerProfile.count = async (args = {}) => {
      const where = args.where;
      if (where?.verificationStatus) return workerProfiles.filter((w) => w.verificationStatus === where.verificationStatus).length;
      return workerProfiles.length;
    };
    prisma.workerProfile.aggregate = async () => ({ _avg: { averageRating: 4.8 } });

    prisma.job.findUnique = async ({ where, include }) => {
      const j = jobs.find((x) => x.id === where.id);
      if (!j) return null;
      const res = { ...j };
      if (include?.dispute) res.dispute = disputes.find((d) => d.jobId === j.id) || null;
      if (include?.worker) res.worker = workerProfile;
      return res;
    };
    prisma.job.count = async (args = {}) => {
      const where = args.where;
      if (where?.status === 'COMPLETED') return jobs.filter((j) => j.status === 'COMPLETED').length;
      return jobs.length;
    };
    prisma.job.update = async ({ where, data }) => {
      const j = jobs.find((x) => x.id === where.id);
      if (j) Object.assign(j, data);
      return j;
    };

    prisma.dispute.create = async ({ data }) => {
      const d = { id: `disp-${disputes.length + 1}`, ...data, createdAt: new Date(), updatedAt: new Date() };
      disputes.push(d);
      return d;
    };
    prisma.dispute.findUnique = async ({ where, include }) => {
      const d = disputes.find((x) => x.id === where.id);
      if (!d) return null;
      const res = { ...d };
      if (include?.job) res.job = jobs.find((j) => j.id === d.jobId);
      return res;
    };
    prisma.dispute.findMany = async (args = {}) => {
      const where = args.where;
      let list = [...disputes];
      if (where?.status) list = list.filter((d) => d.status === where.status);
      return list;
    };
    prisma.dispute.count = async (args = {}) => {
      const where = args.where;
      if (where?.status) return disputes.filter((d) => d.status === where.status).length;
      return disputes.length;
    };
    prisma.dispute.update = async ({ where, data }) => {
      const d = disputes.find((x) => x.id === where.id);
      if (d) Object.assign(d, data);
      return d;
    };

    prisma.notification.create = async ({ data }) => {
      const n = { id: `notif-${notifications.length + 1}`, ...data, createdAt: new Date() };
      notifications.push(n);
      return n;
    };

    prisma.payment.aggregate = async () => ({ _sum: { amount: 1500.0 }, _count: { id: 3 } });

    prisma.$transaction = async (ops) => {
      if (typeof ops === 'function') return await ops(prisma);
      const res = [];
      for (const op of ops) res.push(await op);
      return res;
    };
  });

  // TEST 1: Customer creates dispute -> Status 201 Created & Job status becomes DISPUTED
  it('TEST 1: Customer raises dispute -> 201 Created & Job status becomes DISPUTED', async () => {
    const res = await request(app)
      .post('/api/disputes')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        jobId: 'job-disp-101',
        reason: 'Unfinished electrical work',
        description: 'The worker left before finishing the main switchboard connection.',
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.reason, 'Unfinished electrical work');
    assert.strictEqual(jobs[0].status, 'DISPUTED');
  });

  // TEST 2: Third party user attempts to raise dispute for another user job -> 403 Forbidden
  it('TEST 2: Unauthorized user attempts to raise dispute -> 403 Forbidden', async () => {
    const res = await request(app)
      .post('/api/disputes')
      .set('Authorization', `Bearer ${thirdPartyToken}`)
      .send({
        jobId: 'job-disp-101',
        reason: 'Unauthorized complaint',
        description: 'Attempting to dispute job I do not own.',
      });

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 3: Duplicate dispute attempt for same job -> 400 Bad Request
  it('TEST 3: Duplicate dispute attempt -> 400 Bad Request', async () => {
    await request(app)
      .post('/api/disputes')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ jobId: 'job-disp-101', reason: 'First dispute', description: 'Detailed first dispute description.' });

    const dupRes = await request(app)
      .post('/api/disputes')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ jobId: 'job-disp-101', reason: 'Second dispute', description: 'Detailed second dispute description.' });

    assert.strictEqual(dupRes.statusCode, 400);
    assert.ok(dupRes.body.message.includes('already been raised'));
  });

  // TEST 4: Admin resolves dispute -> Status 200 OK
  it('TEST 4: Admin resolves dispute -> Status 200 OK & resolution recorded', async () => {
    const createRes = await request(app)
      .post('/api/disputes')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ jobId: 'job-disp-101', reason: 'Unfinished work', description: 'Detailed issue description here.' });

    const disputeId = createRes.body.data.id;

    const resolveRes = await request(app)
      .patch(`/api/admin/disputes/${disputeId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED',
        resolution: 'Worker will return to complete remaining task without extra charge.',
      });

    assert.strictEqual(resolveRes.statusCode, 200);
    assert.strictEqual(resolveRes.body.data.status, 'RESOLVED');
    assert.strictEqual(resolveRes.body.data.resolution, 'Worker will return to complete remaining task without extra charge.');
  });

  // TEST 5: Admin updates user status (SUSPENDED) -> 200 OK
  it('TEST 5: Admin updates user status (SUSPENDED) -> 200 OK', async () => {
    const res = await request(app)
      .patch(`/api/admin/users/${workerUser.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accountStatus: 'SUSPENDED' });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.accountStatus, 'SUSPENDED');
  });

  // TEST 6: Admin views platform analytics -> 200 OK
  it('TEST 6: Admin views platform analytics -> 200 OK', async () => {
    const res = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.ok(res.body.data.overview.totalUsers >= 4);
    assert.ok(res.body.data.financials.totalProcessedVolume >= 0);
  });
});
