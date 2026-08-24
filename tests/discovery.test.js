/**
 * BuildConnect Step 4 Hyper-Local Worker Discovery Tests
 * Tests all 20 required discovery, Haversine filtering, sorting, RBAC, and public profile flows.
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app');
const { prisma } = require('../src/config/database');
const JwtUtils = require('../src/utils/jwt');

describe('Step 4: Hyper-Local Worker Discovery & Public Profile Endpoints', () => {
  // In-memory mock database collections
  let users = [];
  let workerProfiles = [];
  let services = [];
  let workerServices = [];
  let workerAvailabilities = [];

  // Helper tokens
  let customerToken, employerToken, workerToken, adminToken;
  let customerUser, employerUser, workerUser, adminUser;
  let electricianService, plumberService;

  beforeEach(async () => {
    users = [];
    workerProfiles = [];
    services = [];
    workerServices = [];
    workerAvailabilities = [];

    const defaultHash = await bcrypt.hash('Password123!', 10);

    // Seed Services
    electricianService = {
      id: 'srv-elec-1',
      name: 'Electrician',
      slug: 'electrician',
      category: 'Electrical',
      description: 'Electrical maintenance',
      isActive: true,
    };
    plumberService = {
      id: 'srv-plumb-2',
      name: 'Plumber',
      slug: 'plumber',
      category: 'Plumbing',
      description: 'Plumbing maintenance',
      isActive: true,
    };
    services.push(electricianService, plumberService);

    // Seed Users
    customerUser = {
      id: 'usr-cust-1',
      name: 'Priya Customer',
      email: 'priya@example.com',
      phone: '9876543201',
      passwordHash: defaultHash,
      role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    employerUser = {
      id: 'usr-emp-2',
      name: 'Vikram Employer',
      email: 'vikram@example.com',
      phone: '9876543202',
      passwordHash: defaultHash,
      role: 'EMPLOYER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    workerUser = {
      id: 'usr-wrk-3',
      name: 'Anil Worker',
      email: 'anil@example.com',
      phone: '9876543203',
      passwordHash: defaultHash,
      role: 'WORKER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    adminUser = {
      id: 'usr-adm-4',
      name: 'Admin User',
      email: 'admin@buildconnect.com',
      phone: '9999999999',
      passwordHash: defaultHash,
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    users.push(customerUser, employerUser, workerUser, adminUser);

    // Generate JWTs
    customerToken = JwtUtils.generateToken({ userId: customerUser.id, role: customerUser.role });
    employerToken = JwtUtils.generateToken({ userId: employerUser.id, role: employerUser.role });
    workerToken = JwtUtils.generateToken({ userId: workerUser.id, role: workerUser.role });
    adminToken = JwtUtils.generateToken({ userId: adminUser.id, role: adminUser.role });

    // Mock Prisma Methods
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

    prisma.service.findFirst = async ({ where }) => {
      if (where.OR) {
        for (const cond of where.OR) {
          if (cond.slug?.equals) {
            const found = services.find((s) => s.slug.toLowerCase() === cond.slug.equals.toLowerCase());
            if (found && (where.isActive === undefined || found.isActive === where.isActive)) return found;
          }
          if (cond.name?.equals) {
            const found = services.find((s) => s.name.toLowerCase() === cond.name.equals.toLowerCase());
            if (found && (where.isActive === undefined || found.isActive === where.isActive)) return found;
          }
          if (cond.id) {
            const found = services.find((s) => s.id === cond.id);
            if (found && (where.isActive === undefined || found.isActive === where.isActive)) return found;
          }
        }
      }
      return null;
    };

    prisma.workerProfile.findMany = async ({ where, include }) => {
      let list = [...workerProfiles];

      if (where?.verificationStatus) {
        list = list.filter((wp) => wp.verificationStatus === where.verificationStatus);
      }
      if (where?.availabilityStatus) {
        list = list.filter((wp) => wp.availabilityStatus === where.availabilityStatus);
      }
      if (where?.latitude?.gte !== undefined && where?.latitude?.lte !== undefined) {
        list = list.filter((wp) => wp.latitude !== null && wp.latitude !== undefined && wp.latitude >= where.latitude.gte && wp.latitude <= where.latitude.lte);
      } else if (where?.latitude?.not === null) {
        list = list.filter((wp) => wp.latitude !== null && wp.latitude !== undefined);
      }
      if (where?.longitude?.gte !== undefined && where?.longitude?.lte !== undefined) {
        list = list.filter((wp) => wp.longitude !== null && wp.longitude !== undefined && wp.longitude >= where.longitude.gte && wp.longitude <= where.longitude.lte);
      } else if (where?.longitude?.not === null) {
        list = list.filter((wp) => wp.longitude !== null && wp.longitude !== undefined);
      }
      if (where?.services?.some?.serviceId) {
        const targetSrvId = where.services.some.serviceId;
        list = list.filter((wp) => workerServices.some((ws) => ws.workerId === wp.id && ws.serviceId === targetSrvId));
      }
      if (where?.user?.accountStatus) {
        list = list.filter((wp) => {
          const u = users.find((x) => x.id === wp.userId);
          return u && u.accountStatus === where.user.accountStatus;
        });
      }

      return list.map((wp) => {
        const res = { ...wp };
        if (include?.user) {
          const u = users.find((x) => x.id === wp.userId);
          res.user = u ? { id: u.id, name: u.name, phone: u.phone } : null;
        }
        if (include?.services) {
          const targetSrvId = include.services.where?.serviceId;
          let wsList = workerServices.filter((ws) => ws.workerId === wp.id);
          if (targetSrvId) wsList = wsList.filter((ws) => ws.serviceId === targetSrvId);
          res.services = wsList.map((ws) => ({
            ...ws,
            service: services.find((s) => s.id === ws.serviceId) || null,
          }));
        }
        return res;
      });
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
        res.user = u ? { id: u.id, name: u.name } : null;
      }
      if (include?.services) {
        res.services = workerServices
          .filter((ws) => ws.workerId === wp.id)
          .map((ws) => ({ ...ws, service: services.find((s) => s.id === ws.serviceId) || null }));
      }
      if (include?.availabilities) {
        res.availabilities = workerAvailabilities.filter((a) => a.workerId === wp.id);
      }
      return res;
    };
  });

  // Helper to add a worker with full setup
  const addWorkerHelper = ({
    id,
    userId,
    name,
    serviceId,
    lat,
    lon,
    verificationStatus = 'VERIFIED',
    availabilityStatus = 'AVAILABLE',
    hourlyRate = 500,
    rating = 4.8,
    jobs = 50,
  }) => {
    const user = {
      id: userId,
      name,
      email: `${name.toLowerCase().replace(/\s+/g, '')}@test.com`,
      phone: `9876543${id.replace(/\D/g, '').padEnd(3, '0')}`,
      passwordHash: 'hash',
      role: 'WORKER',
      accountStatus: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    users.push(user);

    const wp = {
      id,
      userId,
      bio: `Professional ${name}`,
      experienceYears: 6,
      hourlyRate,
      latitude: lat,
      longitude: lon,
      verificationStatus,
      availabilityStatus,
      averageRating: rating,
      totalJobs: jobs,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    workerProfiles.push(wp);

    if (serviceId) {
      workerServices.push({
        id: `ws-${id}-${serviceId}`,
        workerId: id,
        serviceId,
        customRate: hourlyRate,
        experienceMonths: 72,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    return wp;
  };

  // TEST 1: CUSTOMER calls discovery with valid service and coordinates
  it('TEST 1: CUSTOMER calls discovery with valid service and coordinates -> 200 OK', async () => {
    // Worker located 1.4 km from Connaught Place (28.6304, 77.2177)
    addWorkerHelper({
      id: 'wp-1',
      userId: 'usr-w1',
      name: 'Rohan Sharma',
      serviceId: electricianService.id,
      lat: 28.6400,
      lon: 77.2250,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
    });

    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=5')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.count, 1);
    assert.strictEqual(res.body.data.workers[0].name, 'Rohan Sharma');
    assert.ok(res.body.data.workers[0].distanceKm > 0 && res.body.data.workers[0].distanceKm < 5);
  });

  // TEST 2: EMPLOYER calls discovery
  it('TEST 2: EMPLOYER calls discovery -> 200 OK', async () => {
    addWorkerHelper({
      id: 'wp-1',
      userId: 'usr-w1',
      name: 'Rohan Sharma',
      serviceId: electricianService.id,
      lat: 28.6400,
      lon: 77.2250,
    });

    const res = await request(app)
      .get('/api/workers/discover?service=Electrician&latitude=28.6304&longitude=77.2177&radius=10')
      .set('Authorization', `Bearer ${employerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
  });

  // TEST 3: WORKER calls customer discovery endpoint -> 403 Forbidden
  it('TEST 3: WORKER calls customer discovery endpoint -> 403 Forbidden', async () => {
    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.63&longitude=77.21')
      .set('Authorization', `Bearer ${workerToken}`);

    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 4: No authentication
  it('TEST 4: No authentication -> 401 Unauthorized', async () => {
    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.63&longitude=77.21');

    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 5: Invalid latitude
  it('TEST 5: Invalid latitude -> 400 Bad Request', async () => {
    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=999&longitude=77.21')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(JSON.stringify(res.body).includes('Latitude'));
  });

  // TEST 6: Invalid longitude
  it('TEST 6: Invalid longitude -> 400 Bad Request', async () => {
    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.63&longitude=-999')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(JSON.stringify(res.body).includes('Longitude'));
  });

  // TEST 7: Invalid radius
  it('TEST 7: Invalid radius -> 400 Bad Request', async () => {
    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.63&longitude=77.21&radius=500')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(JSON.stringify(res.body).includes('Radius'));
  });

  // TEST 8: Unknown service
  it('TEST 8: Unknown service -> 404 Not Found', async () => {
    const res = await request(app)
      .get('/api/workers/discover?service=rocket-scientist&latitude=28.63&longitude=77.21')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 404);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('not found in catalog'));
  });

  // TEST 9: Worker is VERIFIED and AVAILABLE and within radius -> Included
  it('TEST 9: Worker is VERIFIED and AVAILABLE within radius -> Included (200)', async () => {
    addWorkerHelper({
      id: 'wp-v1',
      userId: 'usr-v1',
      name: 'Valid Worker',
      serviceId: electricianService.id,
      lat: 28.6350,
      lon: 77.2200,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
    });

    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=5')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.count, 1);
    assert.strictEqual(res.body.data.workers[0].name, 'Valid Worker');
  });

  // TEST 10: Worker is PENDING verification -> Excluded
  it('TEST 10: Worker is PENDING verification -> Excluded', async () => {
    addWorkerHelper({
      id: 'wp-pending',
      userId: 'usr-p',
      name: 'Pending Worker',
      serviceId: electricianService.id,
      lat: 28.6350,
      lon: 77.2200,
      verificationStatus: 'PENDING',
      availabilityStatus: 'AVAILABLE',
    });

    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=5')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.count, 0, 'Pending worker must be excluded');
  });

  // TEST 11: Worker is REJECTED -> Excluded
  it('TEST 11: Worker is REJECTED -> Excluded', async () => {
    addWorkerHelper({
      id: 'wp-rejected',
      userId: 'usr-r',
      name: 'Rejected Worker',
      serviceId: electricianService.id,
      lat: 28.6350,
      lon: 77.2200,
      verificationStatus: 'REJECTED',
      availabilityStatus: 'AVAILABLE',
    });

    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=5')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.count, 0, 'Rejected worker must be excluded');
  });

  // TEST 12: Worker is BUSY -> Excluded from default results
  it('TEST 12: Worker is BUSY -> Excluded from default available results', async () => {
    addWorkerHelper({
      id: 'wp-busy',
      userId: 'usr-b',
      name: 'Busy Worker',
      serviceId: electricianService.id,
      lat: 28.6350,
      lon: 77.2200,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'BUSY',
    });

    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=5')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.count, 0, 'Busy worker must be excluded by default');
  });

  // TEST 13: Worker is OFFLINE -> Excluded
  it('TEST 13: Worker is OFFLINE -> Excluded', async () => {
    addWorkerHelper({
      id: 'wp-offline',
      userId: 'usr-off',
      name: 'Offline Worker',
      serviceId: electricianService.id,
      lat: 28.6350,
      lon: 77.2200,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'OFFLINE',
    });

    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=5')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.count, 0, 'Offline worker must be excluded');
  });

  // TEST 14: Worker is outside radius -> Excluded
  it('TEST 14: Worker is outside radius -> Excluded', async () => {
    // Worker located in Noida (~18 km from Connaught Place)
    addWorkerHelper({
      id: 'wp-far',
      userId: 'usr-far',
      name: 'Far Worker',
      serviceId: electricianService.id,
      lat: 28.5355,
      lon: 77.3910,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
    });

    // Customer searches with radius = 5 km
    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=5')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.count, 0, 'Worker outside radius must be excluded');
  });

  // TEST 15: Worker has missing coordinates -> Safely excluded
  it('TEST 15: Worker has missing coordinates -> Safely excluded without crash', async () => {
    addWorkerHelper({
      id: 'wp-no-coords',
      userId: 'usr-nc',
      name: 'No Coords Worker',
      serviceId: electricianService.id,
      lat: null,
      lon: null,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
    });

    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=10')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.count, 0);
  });

  // TEST 16: Two workers at different distances -> Closer worker appears first
  it('TEST 16: Two workers at different distances -> Sorted closest first', async () => {
    // Worker 1 (Closer: ~1 km)
    addWorkerHelper({
      id: 'wp-closer',
      userId: 'usr-close',
      name: 'Closer Worker',
      serviceId: electricianService.id,
      lat: 28.6350,
      lon: 77.2200,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
    });

    // Worker 2 (Further: ~3.5 km)
    addWorkerHelper({
      id: 'wp-further',
      userId: 'usr-far',
      name: 'Further Worker',
      serviceId: electricianService.id,
      lat: 28.6600,
      lon: 77.2300,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
    });

    const res = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=10')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.count, 2);
    assert.strictEqual(res.body.data.workers[0].name, 'Closer Worker');
    assert.strictEqual(res.body.data.workers[1].name, 'Further Worker');
    assert.ok(res.body.data.workers[0].distanceKm < res.body.data.workers[1].distanceKm);
  });

  // TEST 17: Customer attempts to modify discovery data (Read-only check)
  it('TEST 17: Customer attempts to modify discovery data -> Denied (404/405)', async () => {
    const res = await request(app)
      .post('/api/workers/discover')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ fake: 'data' });

    assert.ok(res.statusCode === 404 || res.statusCode === 405);
  });

  // TEST 18: GET /api/workers/:workerId -> Safe public worker information returned
  it('TEST 18: GET /api/workers/:workerId -> Safe public worker profile returned (200)', async () => {
    const wp = addWorkerHelper({
      id: 'wp-pub-1',
      userId: 'usr-pub-1',
      name: 'Deepak Carpenter',
      serviceId: electricianService.id,
      lat: 28.65,
      lon: 77.22,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
      hourlyRate: 450,
      rating: 4.9,
      jobs: 88,
    });

    const res = await request(app)
      .get(`/api/workers/${wp.id}`)
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.name, 'Deepak Carpenter');
    assert.strictEqual(res.body.data.hourlyRate, 450);
    assert.strictEqual(res.body.data.averageRating, 4.9);
    assert.strictEqual(res.body.data.totalJobs, 88);
    assert.strictEqual(res.body.data.verificationStatus, 'VERIFIED');
    assert.strictEqual(res.body.data.services.length, 1);
  });

  // TEST 19: Public worker endpoint for non-existent worker -> 404
  it('TEST 19: Public worker endpoint for non-existent worker -> 404 Not Found', async () => {
    const res = await request(app)
      .get('/api/workers/non-existent-worker-uuid')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 404);
    assert.strictEqual(res.body.success, false);
  });

  // TEST 20: Verify passwordHash and sensitive document data are never returned
  it('TEST 20: Verify passwordHash, private documents, and internal notes are never returned in discovery or public profile', async () => {
    const wp = addWorkerHelper({
      id: 'wp-sec-1',
      userId: 'usr-sec-1',
      name: 'Security Test Worker',
      serviceId: electricianService.id,
      lat: 28.6350,
      lon: 77.2200,
      verificationStatus: 'VERIFIED',
      availabilityStatus: 'AVAILABLE',
    });

    // 1. Check discovery response
    const discRes = await request(app)
      .get('/api/workers/discover?service=electrician&latitude=28.6304&longitude=77.2177&radius=5')
      .set('Authorization', `Bearer ${customerToken}`);

    const discStr = JSON.stringify(discRes.body);
    assert.ok(!discStr.includes('passwordHash'), 'Discovery must not leak passwordHash');
    assert.ok(!discStr.includes('rejectionReason'), 'Discovery must not leak rejectionReason');
    assert.ok(!discStr.includes('documentUrl'), 'Discovery must not leak documentUrl');

    // 2. Check public profile response
    const pubRes = await request(app)
      .get(`/api/workers/${wp.id}`)
      .set('Authorization', `Bearer ${customerToken}`);

    const pubStr = JSON.stringify(pubRes.body);
    assert.ok(!pubStr.includes('passwordHash'), 'Public profile must not leak passwordHash');
    assert.ok(!pubStr.includes('rejectionReason'), 'Public profile must not leak rejectionReason');
    assert.ok(!pubStr.includes('documentUrl'), 'Public profile must not leak documentUrl');
  });
});
