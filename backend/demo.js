// Demo credentials, telemetry and trip history last for this process only.
process.env.DB_PATH = ":memory:";
process.env.TRAFFIC_PROVIDER = "mock";
const port = Number(process.env.DEMO_PORT ?? 3001);
process.env.CORS_ORIGIN = "http://localhost:" + port;
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const express = require("express");
const { app, server, demoDrives } = require("./server");
const { generateToken } = require("./auth");
const { provision } = require("./credentials");
const { loadRoute, presets } = require("../simulationRoute");

const root = path.resolve(__dirname, "../frontend/dist");
app.use(express.static(root));
app.get(["/dashboard/:id", "/history/:id"], (req, res) =>
  res.sendFile(path.join(root, "index.html")),
);

async function prepare() {
  const id = "DEMO-SENSOR";
  const route = loadRoute(process.argv[2] || process.env.SIM_ROUTE);
  const baseUrl = "http://127.0.0.1:" + server.address().port;
  const { deviceKey, pairingCode } = provision(id);
  const password = randomBytes(12).toString("base64url");
  const registration = await fetch(baseUrl + "/api/users/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      arduinoId: id,
      numberPlate: "DEMO 01",
      phoneNumber: "0000000000",
      pairingCode,
      password,
    }),
  });
  if (!registration.ok) throw Error("Demo registration failed");
  const { userId } = await registration.json();
  const local = demoDrives.attach(userId, id, deviceKey, route.name);
  app.locals.localDemo = id;
  app.post("/api/demo/sign-in", async (req, res) => {
    // This disposable demo account exists only on the loopback-only demo server.
    if (!presets.includes(req.body?.city))
      return res.status(400).json({ error: "Choose a listed city." });
    await local.play(req.body.city);
    res.json({
      arduinoId: id,
      token: generateToken({ userId, arduinoId: id }),
    });
  });
  console.log("Sample route:", route.name);
  console.log(
    "Open http://localhost:" +
      server.address().port +
      " and sign in to start the drive.",
  );
  console.log("Sensor ID:", id, "\nPassword:", password);
}
server.listen(port, "127.0.0.1", () =>
  prepare().catch((err) => {
    console.error(err.message);
    process.exit(1);
  }),
);
