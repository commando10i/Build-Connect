/**
 * BuildConnect Step 9 Notifications System Integration Tests
 * Tests in-app notification creation, user listing, unread filtering, and read status updates.
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/app');
const { prisma } = require('../src/config/database');
const JwtUtils = require('../src/utils/jwt');

describe('Step 9: Notifications System Endpoints', () => {
  let users = [];
  let notifications = [];

  let customerToken, customerUser;

  beforeEach(async () => {
    users = [];
    notifications = [];

    const defaultHash = await bcrypt.hash('Password123!', 10);
    customerUser = { id: 'usr-notif-c1', name: 'Notif Customer', email: 'notif@test.com', role: 'CUSTOMER', accountStatus: 'ACTIVE' };
    users.push(customerUser);

    customerToken = JwtUtils.generateToken({ userId: customerUser.id, role: customerUser.role });

    // Seed Notification
    notifications.push({
      id: 'notif-1',
      userId: customerUser.id,
      type: 'JOB_UPDATE',
      title: 'Booking Accepted',
      message: 'Worker accepted your booking request.',
      isRead: false,
      createdAt: new Date(),
    });

    // Mock Prisma
    prisma.user.findUnique = async ({ where }) => users.find((u) => u.id === where.id) || null;

    prisma.notification.findMany = async ({ where, skip = 0, take = 20 }) => {
      let list = notifications.filter((n) => n.userId === where.userId);
      if (where.isRead === false) list = list.filter((n) => !n.isRead);
      return list.slice(skip, skip + take);
    };

    prisma.notification.count = async ({ where }) => {
      let list = notifications.filter((n) => n.userId === where.userId);
      if (where?.isRead === false) list = list.filter((n) => !n.isRead);
      return list.length;
    };

    prisma.notification.findUnique = async ({ where }) => notifications.find((n) => n.id === where.id) || null;

    prisma.notification.update = async ({ where, data }) => {
      const n = notifications.find((x) => x.id === where.id);
      if (n) Object.assign(n, data);
      return n;
    };

    prisma.notification.updateMany = async ({ where, data }) => {
      let count = 0;
      for (const n of notifications) {
        if (n.userId === where.userId && (where.isRead === undefined || n.isRead === where.isRead)) {
          Object.assign(n, data);
          count++;
        }
      }
      return { count };
    };
  });

  // TEST 1: Customer gets notifications list -> 200 OK
  it('TEST 1: Customer retrieves own notifications list -> 200 OK', async () => {
    const res = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.notifications.length, 1);
    assert.strictEqual(res.body.data.unreadCount, 1);
  });

  // TEST 2: Customer marks single notification as read -> 200 OK
  it('TEST 2: Customer marks single notification as read -> 200 OK', async () => {
    const res = await request(app)
      .patch('/api/notifications/notif-1/read')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.isRead, true);
  });

  // TEST 3: Customer marks all notifications as read -> 200 OK
  it('TEST 3: Customer marks all notifications as read -> 200 OK', async () => {
    const res = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.data.updatedCount, 1);
  });
});
