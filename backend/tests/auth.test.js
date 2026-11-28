process.env.DB_PATH = ":memory:";
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const { provision } = require("../credentials");
const { generateToken, verifyToken } = require("../auth");
const { app } = require("../server");

function makeRequest(port, options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: port,
        ...options,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch (e) {
            resolve({ status: res.statusCode, body: data });
          }
        });
      },
    );
    req.on("error", reject);
    if (postData) {
      req.write(
        typeof postData === "string" ? postData : JSON.stringify(postData),
      );
    }
    req.end();
  });
}

describe("Authentication & Authorization", () => {
  let server;
  let testPort;
  let user1Token;
  let user2Token;
  const user1ArduinoId = "USER1-ARD-" + Date.now();
  const user2ArduinoId = "USER2-ARD-" + (Date.now() + 1);

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        testPort = server.address().port;
        resolve();
      });
    });

    // Register User 1
    const res1 = await makeRequest(
      testPort,
      {
        path: "/api/users/register",
        method: "POST",
        headers: { "Content-Type": "application/json" },
      },
      {
        numberPlate: "MH12U1" + Math.floor(Math.random() * 9000 + 1000),
        phoneNumber: "9888888881",
        arduinoId: user1ArduinoId,
        pairingCode: provision(user1ArduinoId).pairingCode,
        password: "test-password-1",
      },
    );
    user1Token = res1.body.token;

    // Register User 2
    const res2 = await makeRequest(
      testPort,
      {
        path: "/api/users/register",
        method: "POST",
        headers: { "Content-Type": "application/json" },
      },
      {
        numberPlate: "MH12U2" + Math.floor(Math.random() * 9000 + 1000),
        phoneNumber: "9888888882",
        arduinoId: user2ArduinoId,
        pairingCode: provision(user2ArduinoId).pairingCode,
        password: "test-password-2",
      },
    );
    user2Token = res2.body.token;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  describe("JWT Token Helpers", () => {
    test("generates and verifies valid token", () => {
      const token = generateToken({ userId: 101, arduinoId: "TEST-ARD" });
      assert.ok(typeof token === "string");
      const decoded = verifyToken(token);
      assert.equal(decoded.userId, 101);
      assert.equal(decoded.arduinoId, "TEST-ARD");
    });

    test("fails verification on tampered token", () => {
      assert.throws(() => {
        verifyToken("invalid.token.payload");
      });
    });
  });

  describe("Dashboard Route Auth", () => {
    test("returns 401 when no Authorization header provided", async () => {
      const res = await makeRequest(testPort, {
        path: `/api/users/${user1ArduinoId}/dashboard`,
        method: "GET",
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.error, "Authorization token required");
    });

    test("returns 401 when invalid token provided", async () => {
      const res = await makeRequest(testPort, {
        path: `/api/users/${user1ArduinoId}/dashboard`,
        method: "GET",
        headers: { Authorization: "Bearer bad_token" },
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.error, "Invalid or expired token");
    });

    test("returns 403 when User 2 token attempts to view User 1 dashboard", async () => {
      const res = await makeRequest(testPort, {
        path: `/api/users/${user1ArduinoId}/dashboard`,
        method: "GET",
        headers: { Authorization: `Bearer ${user2Token}` },
      });
      assert.equal(res.status, 403);
      assert.equal(
        res.body.error,
        "Access forbidden: token does not match requested vehicle sensor",
      );
    });

    test("returns 200 when User 1 accesses their own dashboard with valid token", async () => {
      const res = await makeRequest(testPort, {
        path: `/api/users/${user1ArduinoId}/dashboard`,
        method: "GET",
        headers: { Authorization: `Bearer ${user1Token}` },
      });
      assert.equal(res.status, 200);
      assert.ok(res.body.user);
    });
  });

  describe("History & Trip Access Auth", () => {
    test("returns 403 when User 2 attempts to view User 1 history", async () => {
      const res = await makeRequest(testPort, {
        path: `/api/users/${user1ArduinoId}/history`,
        method: "GET",
        headers: { Authorization: `Bearer ${user2Token}` },
      });
      assert.equal(res.status, 403);
    });

    test("returns 200 when User 1 accesses their own history", async () => {
      const res = await makeRequest(testPort, {
        path: `/api/users/${user1ArduinoId}/history`,
        method: "GET",
        headers: { Authorization: `Bearer ${user1Token}` },
      });
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body));
    });
  });

  describe("Telemetry Ingestion (device authentication)", () => {
    test("requires device credentials for location updates", async () => {
      const res = await makeRequest(
        testPort,
        {
          path: "/api/location",
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
        {
          arduinoId: user1ArduinoId,
          lat: 18.520701,
          lng: 73.855046,
        },
      );
      assert.equal(res.status, 401);
    });

    test("requires device credentials for horn ingestion", async () => {
      const res = await makeRequest(
        testPort,
        {
          path: "/api/horns",
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
        {
          arduinoId: user1ArduinoId,
          lat: 18.520701,
          lng: 73.855046,
        },
      );
      assert.equal(res.status, 401);
    });
  });
});
