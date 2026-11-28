// Keep simulated telemetry and history on a dedicated vehicle for each real owner.
const { randomUUID, randomBytes, createHash } = require("node:crypto");
const { loadRoute, presets } = require("../simulationRoute");
const { simulate } = require("../arduino_simulator");
const { track } = require("../driveModel");
const { requireAuth, generateToken } = require("./auth");
const { provision } = require("./credentials");
const db = require("./db");

function installDemoDrives(app, server, finishTrip) {
  const drives = new Map();
  db.run(
    "CREATE TABLE IF NOT EXISTS demo_owners(owner_id INTEGER PRIMARY KEY, vehicle_id TEXT UNIQUE NOT NULL, city TEXT)",
  );
  db.run(
    "UPDATE trips SET is_active=0,end_time=CURRENT_TIMESTAMP WHERE is_active=1 AND user_id IN (SELECT u.id FROM users u JOIN demo_owners d ON d.vehicle_id=u.arduino_id)",
  );
  function attach(userId, id, key, initialCity, restored = false) {
    let city = initialCity,
      state = restored ? "finished" : "ready",
      controller,
      completion,
      metres = 0;
    let queue = Promise.resolve();
    const enqueue = (task) => {
      const result = queue.then(task);
      queue = result.catch(() => {});
      return result;
    };
    async function stop() {
      controller?.abort();
      await completion;
    }
    function start() {
      const route = loadRoute(city, { vary: true });
      const distance = track(route.points).length;
      city = route.name;
      if (presets.includes(city))
        db.run("UPDATE demo_owners SET city=? WHERE vehicle_id=?", city, id);
      metres = Math.round(distance);
      controller = new AbortController();
      const { signal } = controller;
      state = "running";
      completion = simulate({
        arduinoId: id,
        key,
        route,
        signal,
        baseUrl: "http://127.0.0.1:" + server.address().port,
      })
        .then(() => {
          state = "finished";
        })
        .catch((err) => {
          state = signal.aborted ? "finished" : "failed";
          if (!signal.aborted) console.error("Demo stopped:", err.message);
        })
        .finally(() => {
          finishTrip(userId, id);
          controller = null;
        });
    }
    const drive = {
      userId,
      id,
      status: () => ({
        state,
        city: presets.includes(city) ? city : "custom",
        metres,
      }),
      play: (requested, firstLogin = false) =>
        enqueue(async () => {
          if (firstLogin && state !== "ready") return;
          if (controller && (!requested || requested === city)) return;
          if (controller) await stop();
          if (requested) city = requested;
          start();
        }),
      stop: () => enqueue(stop),
    };
    drives.set(id, drive);
    return drive;
  }
  function forOwner(owner) {
    if (drives.has(owner.arduinoId)) return drives.get(owner.arduinoId);
    const linked = db.get(
      "SELECT vehicle_id,city FROM demo_owners WHERE owner_id=?",
      owner.userId,
    );
    if (linked && drives.has(linked.vehicle_id))
      return drives.get(linked.vehicle_id);
    // A browser can return with the dedicated demo token after a server restart.
    const previous =
      linked ||
      db.get(
        "SELECT vehicle_id,city FROM demo_owners WHERE vehicle_id=?",
        owner.arduinoId,
      );
    const id = previous?.vehicle_id || "DEMO-" + randomUUID();
    const key = db.transaction(() => {
      if (previous) {
        const fresh = randomBytes(32).toString("base64url");
        db.run(
          "UPDATE devices SET device_hash=? WHERE id=?",
          createHash("sha256").update(fresh).digest("hex"),
          id,
        );
        return fresh;
      }
      const { deviceKey } = provision(id);
      db.run("UPDATE devices SET pairing_hash=NULL WHERE id=?", id);
      db.run(
        "INSERT INTO users(number_plate,phone_number,arduino_id) VALUES ('Demo vehicle','',?)",
        id,
      );
      db.run(
        "INSERT INTO demo_owners(owner_id,vehicle_id) VALUES (?,?)",
        owner.userId,
        id,
      );
      return deviceKey;
    });
    const user = db.get("SELECT id FROM users WHERE arduino_id=?", id);
    return attach(user.id, id, key, previous?.city || null, Boolean(previous));
  }
  function lookup(id) {
    const active = drives.get(id);
    if (active) return active;
    const saved = db.get(
      "SELECT owner_id FROM demo_owners WHERE vehicle_id=?",
      id,
    );
    return saved && forOwner({ userId: saved.owner_id, arduinoId: id });
  }
  app.get("/api/demo/options", (_req, res) =>
    res.json({ localSignIn: Boolean(app.locals.localDemo) }),
  );
  app.post("/api/demo/play", requireAuth, async (req, res) => {
    const city = req.body?.city;
    if (!presets.includes(city))
      return res.status(400).json({ error: "Choose a listed city." });
    const drive = forOwner(req.user);
    await drive.play(city);
    res.json({
      arduinoId: drive.id,
      token: generateToken({ arduinoId: drive.id, userId: drive.userId }),
      ...drive.status(),
    });
  });
  app.post("/api/demo/replay", requireAuth, async (req, res) => {
    const drive = lookup(req.user.arduinoId);
    if (!drive) return res.sendStatus(403);
    await drive.play();
    res.json(drive.status());
  });
  return { attach, get: lookup };
}
module.exports = { installDemoDrives };
