process.env.DB_PATH = ":memory:";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { app } = require("../server");
const { provision } = require("../credentials");
const db = require("../db");
test("pair once, sign in, record concurrent retries, close and review a trip", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const send = (path, body, headers = {}) =>
    fetch(base + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  const id = "TEST-UNIT";
  const { deviceKey, pairingCode } = provision(id);
  const owner = {
    arduinoId: id,
    numberPlate: "DEMO123",
    phoneNumber: "9000000000",
    pairingCode,
    password: "my-demo-password",
  };
  assert.equal((await send("/api/users/register", owner)).status, 200);
  assert.equal((await send("/api/users/register", owner)).status, 401);
  assert.equal(
    (await send("/api/users/login", { ...owner, password: "wrong-password" }))
      .status,
    401,
  );
  const { token } = await (await send("/api/users/login", owner)).json();
  const auth = { authorization: "Bearer " + token };
  const device = { "X-Device-Key": deviceKey };
  const event = { arduinoId: id, lat: 18.52, lng: 73.85, eventId: "first" };
  const copies = await Promise.all(
    [1, 2, 3].map(() =>
      send("/api/horns", event, device).then((r) => r.json()),
    ),
  );
  assert.deepEqual(copies[0], copies[2]);
  assert.equal(copies[0].event.traffic_level, "unknown");
  await Promise.all(
    ["second", "third"].map((eventId) =>
      send("/api/horns", { ...event, eventId }, device),
    ),
  );
  assert.equal(
    db.get("SELECT COUNT(*) AS n FROM trips WHERE is_active=1").n,
    1,
  );
  assert.equal(db.get("SELECT total_horns FROM trips").total_horns, 3);
  assert.equal(db.get("SELECT repeated_horns FROM trips").repeated_horns, 1);
  assert.equal((await send("/api/trips/end", event)).status, 401);
  assert.equal((await send("/api/trips/end", event, auth)).status, 200);
  await send("/api/horns", event, device);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM trips").n, 1);
  const [trip] = await (
    await fetch(base + "/api/users/" + id + "/history", { headers: auth })
  ).json();
  assert.equal(trip.id, copies[0].tripId);
  await send("/api/location", { ...event, eventId: "gps" }, device);
  db.run("UPDATE location_updates SET timestamp=datetime('now','-1 minute')");
  const stale = await (
    await send("/api/horns", { ...event, eventId: "late" }, device)
  ).json();
  assert.equal(stale.event.traffic_level, "unknown");
  assert.equal(
    (await send("/api/location", { ...event, lat: null }, device)).status,
    400,
  );
});
