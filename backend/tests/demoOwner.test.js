process.env.DB_PATH = ":memory:";
process.env.OVERPASS_URL = "http://127.0.0.1:1";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { server } = require("../server");
const { provision } = require("../credentials");
test("a paired owner launches the chosen city on a separate vehicle and switches in the browser API", async (t) => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  function request(path, body, token) {
    return fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  assert.equal(
    (await request("/api/demo/play", { city: "mumbai" })).status,
    401,
  );
  assert.equal(
    (await request("/api/demo/sign-in", { city: "mumbai" })).status,
    404,
  );
  const id = "OWNER";
  const owner = await (
    await request("/api/users/register", {
      arduinoId: id,
      numberPlate: "REAL",
      phoneNumber: "0000000000",
      password: "demo-password",
      pairingCode: provision(id).pairingCode,
    })
  ).json();
  assert.equal(
    (await request("/api/demo/play", { city: "unlisted" }, owner.token)).status,
    400,
  );
  const demo = await (
    await request("/api/demo/play", { city: "mumbai" }, owner.token)
  ).json();
  assert.notEqual(demo.arduinoId, id);
  assert.equal(demo.city, "mumbai");
  const real = await (
    await request("/api/users/" + id + "/dashboard", null, owner.token)
  ).json();
  assert.equal(real.activeTrip, null);
  assert.equal(
    (await request("/api/users/" + id + "/dashboard", null, demo.token)).status,
    403,
  );
  const switched = await (
    await request("/api/demo/play", { city: "london" }, owner.token)
  ).json();
  assert.equal(switched.arduinoId, demo.arduinoId);
  assert.equal(switched.city, "london");
  assert.equal(
    (await request("/api/trips/end", { arduinoId: demo.arduinoId }, demo.token))
      .status,
    200,
  );
  const archive = await (
    await request("/api/users/" + demo.arduinoId + "/history", null, demo.token)
  ).json();
  assert.equal(archive.length, 2);
});
