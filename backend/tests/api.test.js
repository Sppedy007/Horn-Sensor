process.env.DB_PATH = ':memory:';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { app } = require('../server');

function makeRequest(port, options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: port,
      ...options
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

describe('API Endpoints and Input Validation', () => {
  let server;
  let testPort;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        testPort = server.address().port;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('POST /api/users/register - validates missing fields', async () => {
    const res = await makeRequest(testPort, {
      path: '/api/users/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { numberPlate: 'AB12', phoneNumber: '' });

    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Missing required fields');
  });

  test('POST /api/users/register - validates invalid phone number', async () => {
    const res = await makeRequest(testPort, {
      path: '/api/users/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { numberPlate: 'MH12AB1234', phoneNumber: 'abc', arduinoId: 'ARD-123' });

    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Invalid phone number format');
  });

  test('POST /api/location - validates invalid coordinates', async () => {
    const res = await makeRequest(testPort, {
      path: '/api/location',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { arduinoId: 'ARD-9988X', lat: 'invalid_lat', lng: 73.85 });

    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Invalid or missing lat/lng coordinates');
  });

  test('POST /api/location - validates coordinates out of bounds', async () => {
    const res = await makeRequest(testPort, {
      path: '/api/location',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { arduinoId: 'ARD-9988X', lat: 100.5, lng: 73.85 });

    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Invalid or missing lat/lng coordinates');
  });

  test('POST /api/horns - validates missing arduinoId', async () => {
    const res = await makeRequest(testPort, {
      path: '/api/horns',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { lat: 18.52, lng: 73.85 });

    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Missing arduinoId');
  });
});
