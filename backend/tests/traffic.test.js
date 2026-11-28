const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  createTrafficProvider,
  MockTrafficProvider,
  OsrmTrafficProvider
} = require('../traffic');

describe('Traffic Providers', () => {
  describe('MockTrafficProvider', () => {
    const mock = new MockTrafficProvider();

    test('cycles through demo levels independently of location',async()=>{
      for(const [lat,lng] of [[-33,151],[0,0],[52,-1]]) {
        assert.deepEqual(await Promise.all([0,20000,40000].map(t=>mock.getTrafficLevel(lat,lng,t))),['none','medium','high']);
      }
    });
  });

  describe('TrafficProvider Factory', () => {
    test('returns MockTrafficProvider when type is "mock"', () => {
      const provider = createTrafficProvider('mock');
      assert.ok(provider instanceof MockTrafficProvider);
    });

    test('returns OsrmTrafficProvider when type is "osrm"', () => {
      const provider = createTrafficProvider('osrm');
      assert.ok(provider instanceof OsrmTrafficProvider);
    });

    test('returns unknown when no source is selected', async () => {
      assert.equal(await createTrafficProvider('').getTrafficLevel(0,0), 'unknown');
    });
  });

  describe('OsrmTrafficProvider (Speed & Congestion Calculations)', () => {
    test('classifies slow speeds (< 15 km/h) as high traffic', async () => {
      const provider = new OsrmTrafficProvider();
      // Stub internal fetch for test determinism
      provider._fetchJson = async () => ({
        routes: [{ distance: 100, duration: 30 }] // 100m in 30s = 12 km/h
      });

      const level = await provider.getTrafficLevel(12.9716, 77.5946); // Bangalore
      assert.equal(level, 'high');
    });

    test('classifies moderate speeds (15-35 km/h) as medium traffic', async () => {
      const provider = new OsrmTrafficProvider();
      provider._fetchJson = async () => ({
        routes: [{ distance: 200, duration: 30 }] // 200m in 30s = 24 km/h
      });

      const level = await provider.getTrafficLevel(19.0760, 72.8777); // Mumbai
      assert.equal(level, 'medium');
    });

    test('classifies free flowing speeds (>= 35 km/h) as none (clear)', async () => {
      const provider = new OsrmTrafficProvider();
      provider._fetchJson = async () => ({
        routes: [{ distance: 500, duration: 36 }] // 500m in 36s = 50 km/h
      });

      const level = await provider.getTrafficLevel(28.6139, 77.2090); // New Delhi
      assert.equal(level, 'none');
    });

    test('gracefully falls back to "unknown" on network or parsing error', async () => {
      const provider = new OsrmTrafficProvider();
      provider._fetchJson = async () => {
        throw new Error('Network timeout');
      };

      const level = await provider.getTrafficLevel(40.7128, -74.0060); // NYC
      assert.equal(level, 'unknown');
    });
  });

  describe('Synthetic route inputs', () => {
    test('maps supplied route durations to speed bands', async () => {
      const bengaluruRoute = [
        { lat: 12.9750, lng: 77.6080, expectedSpeedKmh: 10 }, // Heavy congestion
        { lat: 12.9755, lng: 77.6100, expectedSpeedKmh: 22 }, // Moderate
        { lat: 12.9760, lng: 77.6150, expectedSpeedKmh: 45 }  // Free flow
      ];

      const provider = new OsrmTrafficProvider();
      
      for (const point of bengaluruRoute) {
        provider._fetchJson = async () => ({
          routes: [{ distance: 100, duration: (100 / (point.expectedSpeedKmh / 3.6)) }]
        });

        const level = await provider.getTrafficLevel(point.lat, point.lng);
        if (point.expectedSpeedKmh < 15) {
          assert.equal(level, 'high');
        } else if (point.expectedSpeedKmh < 35) {
          assert.equal(level, 'medium');
        } else {
          assert.equal(level, 'none');
        }
      }
    });
  });
});
