/**
 * Health Endpoints and Middleware Integration Tests
 * Uses Node's built-in test runner and Supertest.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const app = require('../src/app');

describe('BuildConnect Health & Middleware Endpoints', () => {
  it('GET / should return root API status', async () => {
    const res = await request(app).get('/');

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.message, 'BuildConnect API is online');
  });

  it('GET /api/health should return system status (200)', async () => {
    const res = await request(app).get('/api/health');

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.message, 'BuildConnect backend is running');
    assert.strictEqual(typeof res.body.data, 'object');
    assert.strictEqual(res.body.data.status, 'UP');
    assert.strictEqual(res.body.data.service, 'buildconnect-backend');
    assert.strictEqual(typeof res.body.data.uptimeSeconds, 'number');
    assert.ok(res.body.data.timestamp);
  });

  it('GET /api/nonexistent-route should return 404 with standard error format', async () => {
    const res = await request(app).get('/api/nonexistent-route');

    assert.strictEqual(res.statusCode, 404);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('not found'));
    assert.strictEqual(res.body.error, 'RESOURCE_NOT_FOUND');
  });

  it('POST /api/health with invalid JSON should trigger error handler (400)', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"invalid_json": ');

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('Malformed JSON'));
  });
});
