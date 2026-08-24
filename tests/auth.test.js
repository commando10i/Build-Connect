/**
 * BuildConnect Step 2 Authentication & Authorization Tests
 * Tests all 15 required authentication and RBAC flows.
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app');
const { prisma } = require('../src/config/database');
const JwtUtils = require('../src/utils/jwt');

describe('Step 2: Authentication & Authorization Endpoints', () => {
  // In-memory mock database store for reproducible tests
  let mockUsers = [];

  beforeEach(() => {
    mockUsers = [];

    // Mock prisma.user.findUnique
    prisma.user.findUnique = async ({ where, select }) => {
      let user = null;
      if (where.email) {
        user = mockUsers.find((u) => u.email.toLowerCase() === where.email.toLowerCase()) || null;
      } else if (where.phone) {
        user = mockUsers.find((u) => u.phone === where.phone) || null;
      } else if (where.id) {
        user = mockUsers.find((u) => u.id === where.id) || null;
      }

      if (!user) return null;

      if (select) {
        const selected = {};
        for (const key of Object.keys(select)) {
          if (select[key] && user[key] !== undefined) {
            selected[key] = user[key];
          }
        }
        return selected;
      }
      return { ...user };
    };

    // Mock prisma.user.create
    prisma.user.create = async ({ data, select }) => {
      const newUser = {
        id: `user-uuid-${mockUsers.length + 1}`,
        name: data.name,
        email: data.email,
        phone: data.phone,
        passwordHash: data.passwordHash,
        role: data.role,
        accountStatus: data.accountStatus || 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockUsers.push(newUser);

      if (select) {
        const selected = {};
        for (const key of Object.keys(select)) {
          if (select[key] && newUser[key] !== undefined) {
            selected[key] = newUser[key];
          }
        }
        return selected;
      }
      return { ...newUser };
    };
  });

  // TEST 1: Register CUSTOMER
  it('Test 1: Should register a CUSTOMER successfully (201)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Rahul Kumar',
        email: 'rahul@example.com',
        phone: '9876543210',
        password: 'Password123!',
        role: 'CUSTOMER',
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.user.role, 'CUSTOMER');
    assert.strictEqual(res.body.data.user.email, 'rahul@example.com');
    assert.ok(res.body.data.token, 'JWT token should be returned');
    assert.strictEqual(res.body.data.user.passwordHash, undefined, 'passwordHash must never be exposed');
  });

  // TEST 2: Register WORKER
  it('Test 2: Should register a WORKER successfully (201)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Amit Sharma',
        email: 'amit@example.com',
        phone: '9876543211',
        password: 'Password123!',
        role: 'WORKER',
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.user.role, 'WORKER');
    assert.ok(res.body.data.token);
  });

  // TEST 3: Register EMPLOYER
  it('Test 3: Should register an EMPLOYER successfully (201)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Pooja Singh',
        email: 'pooja@example.com',
        phone: '9876543212',
        password: 'Password123!',
        role: 'EMPLOYER',
      });

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.user.role, 'EMPLOYER');
    assert.ok(res.body.data.token);
  });

  // TEST 4: Attempt ADMIN registration (Must be rejected)
  it('Test 4: Should reject public ADMIN registration (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Admin Attempt',
        email: 'admin_hack@example.com',
        phone: '9876543213',
        password: 'Password123!',
        role: 'ADMIN',
      });

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(
      JSON.stringify(res.body).includes('Public registration as ADMIN is not allowed'),
      'Should reject admin registration'
    );
  });

  // TEST 5: Duplicate email rejection
  it('Test 5: Should reject registration with duplicate email (409)', async () => {
    // Register first user
    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'User One',
        email: 'duplicate@example.com',
        phone: '9876543220',
        password: 'Password123!',
        role: 'CUSTOMER',
      });

    // Attempt second registration with same email
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'User Two',
        email: 'duplicate@example.com',
        phone: '9876543221',
        password: 'Password123!',
        role: 'CUSTOMER',
      });

    assert.strictEqual(res.statusCode, 409);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('email already exists'));
  });

  // TEST 6: Duplicate phone rejection
  it('Test 6: Should reject registration with duplicate phone (409)', async () => {
    // Register first user
    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'User One',
        email: 'phone1@example.com',
        phone: '9876543230',
        password: 'Password123!',
        role: 'CUSTOMER',
      });

    // Attempt second registration with same phone
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'User Two',
        email: 'phone2@example.com',
        phone: '9876543230',
        password: 'Password123!',
        role: 'CUSTOMER',
      });

    assert.strictEqual(res.statusCode, 409);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('phone number already exists'));
  });

  // TEST 7: Correct login (Returns JWT)
  it('Test 7: Should login with correct credentials and return JWT (200)', async () => {
    // Create user in mock DB
    const passwordHash = await bcrypt.hash('CorrectPassword123!', 10);
    mockUsers.push({
      id: 'test-user-login-1',
      name: 'Login Tester',
      email: 'login@example.com',
      phone: '9876543240',
      passwordHash,
      role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'login@example.com',
        password: 'CorrectPassword123!',
      });

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.data.token, 'Must return JWT token');
    assert.strictEqual(res.body.data.user.email, 'login@example.com');
    assert.strictEqual(res.body.data.user.passwordHash, undefined);
  });

  // TEST 8: Incorrect password
  it('Test 8: Should reject login with incorrect password (401)', async () => {
    const passwordHash = await bcrypt.hash('CorrectPassword123!', 10);
    mockUsers.push({
      id: 'test-user-login-2',
      name: 'Login Tester 2',
      email: 'login2@example.com',
      phone: '9876543241',
      passwordHash,
      role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'login2@example.com',
        password: 'WrongPassword999!',
      });

    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.message, 'Invalid email or password');
  });

  // TEST 9: GET /api/auth/me with valid token
  it('Test 9: Should return current user profile with valid Bearer token (200)', async () => {
    const user = {
      id: 'user-me-1',
      name: 'Me Tester',
      email: 'me@example.com',
      phone: '9876543250',
      passwordHash: 'hashed_password_sample',
      role: 'WORKER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockUsers.push(user);

    const token = JwtUtils.generateToken({ userId: user.id, role: user.role });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.user.id, user.id);
    assert.strictEqual(res.body.data.user.email, user.email);
    assert.strictEqual(res.body.data.user.passwordHash, undefined);
  });

  // TEST 10: GET /api/auth/me without token (401)
  it('Test 10: Should reject GET /api/auth/me without token (401)', async () => {
    const res = await request(app).get('/api/auth/me');

    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('Authentication required'));
  });

  // TEST 11: GET /api/auth/me with invalid token (401)
  it('Test 11: Should reject GET /api/auth/me with invalid token (401)', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid_garbage_token_12345');

    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('token') || res.body.message.includes('Authentication'));
  });

  // TEST 12: CUSTOMER accessing ADMIN test route (403)
  it('Test 12: Should deny CUSTOMER access to ADMIN route (403 Forbidden)', async () => {
    const customer = {
      id: 'customer-rbac-1',
      name: 'Regular Customer',
      email: 'cust@example.com',
      phone: '9876543260',
      passwordHash: 'hash',
      role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockUsers.push(customer);

    const customerToken = JwtUtils.generateToken({ userId: customer.id, role: customer.role });

    const res = await request(app)
      .get('/api/auth/test/admin')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('permission'));
  });

  // TEST 13: ADMIN accessing ADMIN test route (200)
  it('Test 13: Should allow ADMIN access to ADMIN route (200)', async () => {
    const admin = {
      id: 'admin-rbac-1',
      name: 'System Admin',
      email: 'admin_test@example.com',
      phone: '9876543270',
      passwordHash: 'hash',
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockUsers.push(admin);

    const adminToken = JwtUtils.generateToken({ userId: admin.id, role: admin.role });

    const res = await request(app)
      .get('/api/auth/test/admin')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.role, 'ADMIN');
  });

  // TEST 14: Suspended user attempts login (403)
  it('Test 14: Should reject login for SUSPENDED account (403)', async () => {
    const passwordHash = await bcrypt.hash('SuspendedPassword123!', 10);
    mockUsers.push({
      id: 'suspended-user-1',
      name: 'Suspended Person',
      email: 'suspended@example.com',
      phone: '9876543280',
      passwordHash,
      role: 'CUSTOMER',
      accountStatus: 'SUSPENDED',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'suspended@example.com',
        password: 'SuspendedPassword123!',
      });

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('suspended'));
  });

  // TEST 15: Verify passwordHash is never included in API responses
  it('Test 15: Should never include passwordHash in registration, login, or /me responses', async () => {
    // 1. Register check
    const regRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Security Tester',
        email: 'security@example.com',
        phone: '9876543290',
        password: 'SecurePassword123!',
        role: 'CUSTOMER',
      });

    assert.strictEqual(regRes.body.data.user.passwordHash, undefined);
    assert.ok(!JSON.stringify(regRes.body).includes('passwordHash'));

    // 2. Login check
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'security@example.com',
        password: 'SecurePassword123!',
      });

    assert.strictEqual(loginRes.body.data.user.passwordHash, undefined);
    assert.ok(!JSON.stringify(loginRes.body).includes('passwordHash'));

    // 3. /me check
    const token = loginRes.body.data.token;
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    assert.strictEqual(meRes.body.data.user.passwordHash, undefined);
    assert.ok(!JSON.stringify(meRes.body).includes('passwordHash'));
  });
});
