/**
 * BuildConnect Step 10 Payment & Transaction System Integration Tests
 * Tests payment initiation, status confirmation, transaction isolation, and user payment history.
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app');
const { prisma } = require('../src/config/database');
const JwtUtils = require('../src/utils/jwt');

describe('Step 10: Payment & Transaction System Endpoints', () => {
  let users = [];
  let workerProfiles = [];
  let services = [];
  let jobs = [];
  let payments = [];
  let notifications = [];

  let customerToken, workerToken, thirdPartyToken;
  let customerUser, workerUser, thirdPartyUser;
  let workerProfile;
  let elecService;

  beforeEach(async () => {
    users = [];
    workerProfiles = [];
    services = [];
    jobs = [];
    payments = [];
    notifications = [];

    const defaultHash = await bcrypt.hash('Password123!', 10);
    customerUser = { id: 'usr-pay-c1', name: 'Pay Customer', email: 'pay_c@test.com', role: 'CUSTOMER', accountStatus: 'ACTIVE' };
    workerUser = { id: 'usr-pay-w1', name: 'Pay Worker', email: 'pay_w@test.com', role: 'WORKER', accountStatus: 'ACTIVE' };
    thirdPartyUser = { id: 'usr-pay-3p', name: 'Other User', email: 'other@test.com', role: 'CUSTOMER', accountStatus: 'ACTIVE' };
    users.push(customerUser, workerUser, thirdPartyUser);

    workerProfile = { id: 'wp-pay-1', userId: workerUser.id, verificationStatus: 'VERIFIED' };
    workerProfiles.push(workerProfile);

    elecService = { id: 'srv-pay-1', name: 'Electrician' };
    services.push(elecService);

    customerToken = JwtUtils.generateToken({ userId: customerUser.id, role: customerUser.role });
    workerToken = JwtUtils.generateToken({ userId: workerUser.id, role: workerUser.role });
    thirdPartyToken = JwtUtils.generateToken({ userId: thirdPartyUser.id, role: thirdPartyUser.role });

    // Seed Completed Job
    jobs.push({
      id: 'job-pay-101',
      customerId: customerUser.id,
      workerId: workerProfile.id,
      serviceId: elecService.id,
      estimatedPrice: 650.0,
      finalPrice: 650.0,
      status: 'COMPLETED',
      createdAt: new Date(),
    });

    // Mock Prisma
    prisma.user.findUnique = async ({ where }) => users.find((u) => u.id === where.id) || null;
    prisma.workerProfile.findUnique = async ({ where }) => workerProfiles.find((w) => w.id === where.id || w.userId === where.userId) || null;

    prisma.job.findUnique = async ({ where, include }) => {
      const j = jobs.find((x) => x.id === where.id);
      if (!j) return null;
      const res = { ...j };
      if (include?.payment) res.payment = payments.find((p) => p.jobId === j.id) || null;
      if (include?.worker) res.worker = workerProfile;
      if (include?.service) res.service = elecService;
      return res;
    };

    prisma.payment.create = async ({ data, include }) => {
      const p = { id: `pay-${payments.length + 1}`, ...data, createdAt: new Date(), updatedAt: new Date() };
      payments.push(p);
      const res = { ...p };
      if (include?.job) res.job = { id: p.jobId, service: elecService };
      return res;
    };

    prisma.payment.findUnique = async ({ where, include }) => {
      let p = null;
      if (where.id) p = payments.find((x) => x.id === where.id) || null;
      if (where.jobId) p = payments.find((x) => x.jobId === where.jobId) || null;
      if (!p) return null;
      const res = { ...p };
      if (include?.job) res.job = { id: p.jobId, service: elecService };
      if (include?.worker) res.worker = { userId: workerUser.id };
      if (include?.customer) res.customer = { id: customerUser.id, name: customerUser.name };
      return res;
    };

    prisma.payment.update = async ({ where, data }) => {
      const p = payments.find((x) => x.id === where.id);
      if (p) Object.assign(p, data);
      return p;
    };

    prisma.payment.findMany = async ({ where, skip = 0, take = 10 }) => {
      let list = payments.filter((p) => p.customerId === where.OR[0].customerId || p.workerId === where.OR[1]?.workerId);
      return list.slice(skip, skip + take);
    };

    prisma.payment.count = async ({ where }) => payments.length;

    prisma.notification.create = async ({ data }) => {
      const n = { id: `notif-${notifications.length + 1}`, ...data, createdAt: new Date() };
      notifications.push(n);
      return n;
    };
  });

  // TEST 1: Customer initiates payment for COMPLETED job -> 201 Created
  it('TEST 1: Customer initiates payment -> 201 Created & transaction ID generated', async () => {
    const res = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        jobId: 'job-pay-101',
        amount: 650,
        paymentMethod: 'UPI',
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.amount, 650);
    assert.strictEqual(res.body.data.status, 'PENDING');
    assert.ok(res.body.data.transactionId.startsWith('TXN-'));
  });

  // TEST 2: Customer confirms initiated payment -> 200 OK
  it('TEST 2: Customer confirms payment -> 200 OK & status COMPLETED', async () => {
    const initRes = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ jobId: 'job-pay-101', amount: 650, paymentMethod: 'CARD' });

    const paymentId = initRes.body.data.id;

    const confirmRes = await request(app)
      .patch(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ transactionId: 'TXN-CONFIRM-9999' });

    assert.strictEqual(confirmRes.statusCode, 200);
    assert.strictEqual(confirmRes.body.data.status, 'COMPLETED');
  });

  // TEST 3: Unauthorized user attempts to view job payment -> 403 Forbidden
  it('TEST 3: Unauthorized user attempts to view job payment -> 403 Forbidden', async () => {
    await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ jobId: 'job-pay-101', amount: 650 });

    const res = await request(app)
      .get('/api/payments/job/job-pay-101')
      .set('Authorization', `Bearer ${thirdPartyToken}`);

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 4: Customer retrieves payment transaction history -> 200 OK
  it('TEST 4: Customer retrieves payment history -> 200 OK', async () => {
    await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ jobId: 'job-pay-101', amount: 650 });

    const res = await request(app)
      .get('/api/payments/my')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.payments.length, 1);
  });
});
