import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrafficSegments, getTrafficColor } from './trafficSegments.js';

describe('trafficSegments utility', () => {
  test('getTrafficColor maps traffic levels to appropriate colors', () => {
    assert.equal(getTrafficColor('high'), '#ff827e');
    assert.equal(getTrafficColor('medium'), '#ffc46f');
    assert.equal(getTrafficColor('none'), '#59dcf0');
    assert.equal(getTrafficColor('other'), '#59dcf0');
  });

  test('buildTrafficSegments handles empty or null path', () => {
    assert.deepEqual(buildTrafficSegments([]), []);
    assert.deepEqual(buildTrafficSegments(null), []);
  });

  test('buildTrafficSegments groups contiguous points by traffic level with overlapping boundary', () => {
    const path = [
      { lat: 18.520, lng: 73.855, traffic_level: 'medium' },
      { lat: 18.521, lng: 73.856, traffic_level: 'medium' },
      { lat: 18.523, lng: 73.857, traffic_level: 'high' },
      { lat: 18.525, lng: 73.859, traffic_level: 'high' },
      { lat: 18.527, lng: 73.861, traffic_level: 'none' }
    ];

    const segments = buildTrafficSegments(path);
    assert.equal(segments.length, 3);

    // First segment (medium): points 0 and 1, plus overlapping point 2
    assert.equal(segments[0].traffic, 'medium');
    assert.deepEqual(segments[0].positions, [
      [18.520, 73.855],
      [18.521, 73.856],
      [18.523, 73.857]
    ]);

    // Second segment (high): points 2 and 3, plus overlapping point 4
    assert.equal(segments[1].traffic, 'high');
    assert.deepEqual(segments[1].positions, [
      [18.523, 73.857],
      [18.525, 73.859],
      [18.527, 73.861]
    ]);

    // Third segment (none): point 4
    assert.equal(segments[2].traffic, 'none');
    assert.deepEqual(segments[2].positions, [
      [18.527, 73.861]
    ]);
  });
});
