process.env.DB_PATH = ":memory:";
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const { provision } = require("../credentials");
const ioClient = require("socket.io-client");
const { server } = require("../server");

let deviceKey, ownerToken;
function makeHttpRequest(port, path, method, payload) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      eventId: require("node:crypto").randomUUID(),
      ...payload,
    });
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method,
        headers: {
          "Content-Type": "application/json",
          "X-Device-Key": deviceKey,
          Authorization: "Bearer " + ownerToken,
          "Content-Length": Buffer.byteLength(postData),
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve(JSON.parse(data)));
      },
    );
    req.on("error", reject);
    req.write(postData);
    req.end();
  });
}

describe("Socket.io Real-Time Push Events", () => {
  let testPort;
  let clientSocket;
  let otherClientSocket;
  const testArduinoId = "SOCKET-TEST-ARD-" + Date.now();
  const otherArduinoId = "OTHER-ARD-" + Date.now();

  before(async () => {
    await new Promise((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        testPort = server.address().port;
        resolve();
      });
    });

    const first = provision(testArduinoId),
      second = provision(otherArduinoId);
    deviceKey = first.deviceKey;
    const owner = await makeHttpRequest(
      testPort,
      "/api/users/register",
      "POST",
      {
        numberPlate: "MH12SOCK" + Math.floor(Math.random() * 9000 + 1000),
        phoneNumber: "9111111111",
        arduinoId: testArduinoId,
        pairingCode: first.pairingCode,
        password: "test-password-1",
      },
    );

    ownerToken = owner.token;
    const other = await makeHttpRequest(
      testPort,
      "/api/users/register",
      "POST",
      {
        numberPlate: "MH12OTHR" + Math.floor(Math.random() * 9000 + 1000),
        phoneNumber: "9222222222",
        arduinoId: otherArduinoId,
        pairingCode: second.pairingCode,
        password: "test-password-2",
      },
    );

    // Connect primary client
    clientSocket = ioClient(`http://127.0.0.1:${testPort}`, {
      auth: { token: owner.token },
    });
    await new Promise((resolve) => clientSocket.on("connect", resolve));
    clientSocket.emit("join", { arduinoId: testArduinoId });

    // Connect other client
    otherClientSocket = ioClient(`http://127.0.0.1:${testPort}`, {
      auth: { token: other.token },
    });
    await new Promise((resolve) => otherClientSocket.on("connect", resolve));
    otherClientSocket.emit("join", { arduinoId: otherArduinoId });
  });

  after(async () => {
    if (clientSocket) clientSocket.disconnect();
    if (otherClientSocket) otherClientSocket.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test("pushes location:update event to room on POST /api/location", async () => {
    let receivedOther = false;
    otherClientSocket.on("location:update", () => {
      receivedOther = true;
    });

    const updatePromise = new Promise((resolve) => {
      clientSocket.once("location:update", (data) => {
        resolve(data);
      });
    });

    await makeHttpRequest(testPort, "/api/location", "POST", {
      arduinoId: testArduinoId,
      lat: 18.5245,
      lng: 73.858,
    });

    const received = await updatePromise;
    assert.equal(received.lat, 18.5245);
    assert.equal(received.lng, 73.858);
    assert.ok(received.traffic_level);
    assert.equal(receivedOther, false, "Other room should not receive update");
  });

  test("pushes horn:new event to room on POST /api/horns", async () => {
    const hornPromise = new Promise((resolve) => {
      clientSocket.once("horn:new", (data) => {
        resolve(data);
      });
    });

    await makeHttpRequest(testPort, "/api/horns", "POST", {
      arduinoId: testArduinoId,
      lat: 18.5245,
      lng: 73.858,
    });

    const received = await hornPromise;
    assert.ok(received.event);
    assert.equal(received.event.lat, 18.5245);
    assert.ok(typeof received.total_horns === "number");
    assert.ok(typeof received.repeated_horns === "number");
  });

  test("pushes trip:ended event on POST /api/trips/end", async () => {
    const endPromise = new Promise((resolve) => {
      clientSocket.once("trip:ended", (data) => {
        resolve(data);
      });
    });

    await makeHttpRequest(testPort, "/api/trips/end", "POST", {
      arduinoId: testArduinoId,
    });

    const received = await endPromise;
    assert.equal(received.arduinoId, testArduinoId);
  });
});
