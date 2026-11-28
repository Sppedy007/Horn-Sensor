const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadRoute, presets } = require("../../simulationRoute");
const { HornPattern, localArea } = require("../../hornModel");
const { track } = require("../../driveModel");
function seed(value) {
  return () =>
    (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}
test("every demo city produces distinct lengths and turn sequences on sourced roads", () => {
  for (const city of presets) {
    const lengths = new Set(),
      shapes = new Set();
    const random = seed(3421);
    for (let i = 0; i < 36; i++) {
      const road = track(loadRoute(city, { vary: true, random }).points);
      assert.ok(road.length > 40);
      lengths.add(Math.round(road.length));
      shapes.add(road.turns.map((t) => Math.round(t.at)).join(","));
    }
    assert.ok(lengths.size > 15, city);
    assert.ok(shapes.size > 4, city);
  }
});
test("regional horns vary under identical conditions, including bursts and quiet spells", () => {
  const totals = {};
  for (const area of presets) {
    let count = 0,
      repeats = 0,
      longGaps = 0;
    for (let i = 1; i <= 45; i++) {
      const pattern = new HornPattern(area, seed(i * 829));
      let last = -100;
      for (let t = 0; t < 180; t += 0.5) {
        if (
          pattern.press(0.5, { waiting: false, speedKmh: 24, signal: null })
        ) {
          repeats += Number(t - last < 2);
          longGaps += Number(t - last > 10);
          last = t;
          count++;
        }
      }
    }
    assert.ok(repeats > 0 && longGaps > 0, area);
    totals[area] = count;
  }
  assert.ok(totals.mumbai > 2 * totals.london);
  assert.ok(totals.nairobi > totals.sydney);
  assert.equal(new Set(Object.values(totals)).size, presets.length);
  assert.equal(localArea("custom", { lat: 18.94, lng: 72.84 }), "mumbai");
  assert.equal(localArea("custom", { lat: 0, lng: 0 }), "default");
});
