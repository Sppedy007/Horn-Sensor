const { randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { loadRoute } = require("./simulationRoute");
const { track, Drive } = require("./driveModel");
const { signalsFor } = require("./signalData");

const { HornPattern, localArea } = require("./hornModel");

async function simulate({ arduinoId, key, route, baseUrl, signal }) {
  const { points, name, signalBindings } = route;
  const road = track(points),
    drive = new Drive(road);
  const signals = signalsFor(road, name, signalBindings);
  const send = async (kind, point, simulation) => {
    signal.throwIfAborted();
    const data = {
      arduinoId,
      eventId: randomUUID(),
      lat: point.lat,
      lng: point.lng,
      simulation,
    };
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      try {
        const r = await fetch(baseUrl + "/api/" + kind, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Device-Key": key },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(5000),
        });
        if (!r.ok) throw Error("Telemetry returned " + r.status);
        return;
      } catch (err) {
        if (attempt >= 2) throw err;
        await delay(400, undefined, { signal });
      }
    }
  };
  await send("location", points[0], {
    speedKmh: 0,
    waiting: false,
    signal: null,
  });
  await signals.load(0);
  console.log("Simulating", name);
  const horns = new HornPattern(localArea(name, points[0]));
  let vertex = 1;
  while (drive.distance < road.length) {
    const tick = performance.now();
    const update = drive.step(
      0.5,
      signals.near(drive.distance),
      signals.observed,
    );
    const simulation = {
      speedKmh: update.speedKmh,
      waiting: update.waiting,
      signal: update.signal,
    };
    while (vertex < points.length && road.distances[vertex] < drive.distance) {
      await send("location", points[vertex++], simulation);
    }
    await send("location", update, simulation);
    if (horns.press(0.5, update)) {
      await send("horns", update);
    }
    if (update.done) break;
    await delay(Math.max(0, 500 - (performance.now() - tick)), undefined, {signal});
  }
}
module.exports = { simulate };
if (require.main === module) {
  const key = process.env.DEVICE_KEY;
  if (!key) throw Error("Set DEVICE_KEY to the provisioned simulator key.");
  simulate({
    arduinoId: process.env.ARDUINO_ID || "ARD-9988X", key,
    route: loadRoute(process.argv[2] || process.env.SIM_ROUTE, {vary:true}),
    baseUrl: "http://127.0.0.1:3001", signal: new AbortController().signal,
  }).catch(err => { console.error(err.message); process.exitCode = 1; });
}
