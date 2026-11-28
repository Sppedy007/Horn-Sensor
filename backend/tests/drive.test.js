const { test } = require("node:test");
const assert = require("node:assert/strict");
const { track, projectSignals, Drive, SignalClock } = require("../../driveModel");
const { signalsFor } = require("../../signalData");
const road = track([
  { lat: 0, lng: 0 },
  { lat: 0, lng: 0.003 },
]);
const [signal] = projectSignals(road, [
  { lat: 0, lng: 0.00075 },
  { lat: 0.003, lng: 0.001 },
]);
test("car decelerates, waits perfectly still before the line, then accelerates through green", () => {
  const d = new Drive(road);
  let lastPosition,
    parked = 0,
    braked = false,
    previousSpeed = 0;
  for (let i = 0; i < 120; i++) {
    const u = d.step(0.5, [signal], () => "red");
    assert.ok(d.distance <= signal.at - 3 + 0.001);
    if (d.speed < previousSpeed) braked = true;
    previousSpeed = d.speed;
    if (u.waiting) {
      assert.equal(u.speedKmh, 0);
      assert.equal(u.signal.phaseSource, "observed");
      if (lastPosition) assert.deepEqual([u.lat, u.lng], lastPosition);
      lastPosition = [u.lat, u.lng];
      parked++;
    }
  }
  assert.ok(braked && parked > 20);
  d.step(0.5, [signal], () => "green");
  assert.ok(d.speed > 0 && d.speed < 2);
  for (let i = 0; i < 10; i++) d.step(0.5, [signal], () => "green");
  assert.ok(d.distance > signal.at);
});
test("a green approach stays moving; a distant cross street does not create a light", () => {
  const d = new Drive(road);
  assert.equal(projectSignals(road, [{ lat: 0.003, lng: 0.001 }]).length, 0);
  while (d.distance < signal.at + 5)
    assert.equal(d.step(0.5, [signal], () => "green").waiting, false);
});
test("a route with no usable signal data gets a generated position and finite red cycle", async (t) => {
  t.mock.method(global, "fetch", async () => {
    throw Error("offline");
  });
  const s = signalsFor(road, "custom", [], () => 0);
  await s.load(0);
  const lights = s.near(0);
  assert.equal(lights[0].locationSource, "generated");
  const d = new Drive(road, new SignalClock(() => 0));
  let waiting = false,
    released = false;
  for (let i = 0; i < 240; i++) {
    const u = d.step(0.5, lights);
    waiting ||= u.waiting;
    if (waiting && d.distance > lights[0].at) released = true;
  }
  assert.ok(waiting && released);
});
test("live phase expires; offline and unsupported colours delegate to the simulator", async (t) => {
  t.mock.method(global, "fetch", async () => ({
    ok: true,
    json: async () => ({
      value: [{ phenomenonTime: new Date().toISOString(), result: 1 }],
    }),
  }));
  const s = signalsFor(road, "custom");
  const bound = { hamburgStream: 19 };
  assert.equal(s.observed(bound), null);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(s.observed(bound), "red");
  const future = Date.now() + 16000;
  t.mock.method(Date, "now", () => future);
  assert.equal(s.observed(bound), null);
});

test("signals follow elapsed time independently of vehicle approach or polling frequency", () => {
  const first = new SignalClock(() => 0);
  const other = new SignalClock(() => 0.55);
  assert.equal(first.phase(signal, 0), "red");
  assert.equal(other.phase(signal, 0), "green");
  for (let t=0; t<90; t+=0.5) {
    const near = {...signal, at: 1};
    assert.equal(first.phase(signal,t), first.phase(near,t));
  }
  const late = new SignalClock(() => 0);
  assert.equal(late.phase(signal, 91), first.phase(signal, 91));
  assert.equal(first.phase(signal, 15.5), "red");
  assert.equal(first.phase(signal, 16), "green");
  assert.equal(first.phase(signal, 34), "amber");
  assert.equal(first.phase(signal, 37), "red");
});

test("a junction redraws its cycle durations and gives the same readings when polled sparsely", () => {
  const dense = new SignalClock(() => 0);
  const sparse = new SignalClock(() => 0);
  const redDurations = new Set();
  let redStart = 0;
  for (let t = 0; t <= 500; t++) {
    const phase = dense.phase(signal, t);
    if (phase === "red" && redStart === null) redStart = t;
    if (phase !== "red" && redStart !== null) {
      redDurations.add(t - redStart);
      redStart = null;
    }
    if (t % 17 === 0) assert.equal(sparse.phase(signal, t), phase);
  }
  assert.ok(redDurations.size > 2);
});
