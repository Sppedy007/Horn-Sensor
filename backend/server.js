require("dotenv").config({ quiet: true });
const express = require("express");
const cors = require("cors");
const http = require("node:http");
const { Server } = require("socket.io");
const db = require("./db");
const {
  verifyToken,
  generateToken,
  requireAuth,
  requireMatchingUser,
} = require("./auth");
const { matches, passwordHash, verifyPassword } = require("./credentials");
const { classifyHorn, WINDOW_SECONDS } = require("./hornPolicy");
const { defaultProvider: traffic } = require("./traffic");

const app = express();
const server = http.createServer(app);
const origin = process.env.CORS_ORIGIN || "http://localhost:5173";
app.use(cors({ origin }), express.json({ limit: "16kb" }));
const io = new Server(server, { cors: { origin } });
io.use((socket, next) => {
  try {
    socket.data.owner = verifyToken(socket.handshake.auth.token);
    next();
  } catch {
    next(new Error("Sign in required"));
  }
});
io.on("connection", (socket) => {
  socket.join(socket.data.owner.arduinoId);
  const expiry = setTimeout(
    () => socket.disconnect(true),
    Math.max(0, socket.data.owner.exp * 1000 - Date.now()),
  );
  socket.on("disconnect", () => clearTimeout(expiry));
});

const clean = (v) => (typeof v === "string" ? v.trim() : "");
const deny = (res) =>
  res.status(401).json({ error: "Credentials could not be verified" });
const validPassword = (v) =>
  typeof v === "string" && v.length >= 10 && v.length <= 128;
function session(res, user) {
  const claims = { userId: user.id, arduinoId: user.arduino_id };
  return res.json({ ...claims, token: generateToken(claims) });
}
app.post("/api/users/register", async (req, res) => {
  const { pairingCode, password } = req.body || {};
  const id = clean(req.body?.arduinoId);
  const plate = clean(req.body?.numberPlate);
  const phone = clean(req.body?.phoneNumber).replace(/[ ()-]/g, "");
  if (!plate || !phone || !id)
    return res.status(400).json({ error: "Missing required fields" });
  if (!/^\+?\d{4,15}$/.test(phone))
    return res.status(400).json({ error: "Invalid phone number format" });
  if (plate.length < 1 || plate.length > 20 || !validPassword(password))
    return res.status(400).json({
      error: "Check the number plate and use a password of 10–128 characters.",
    });
  const device = db.get("SELECT pairing_hash FROM devices WHERE id=?", id);
  if (!matches(pairingCode, device?.pairing_hash)) return deny(res);
  const hash = await passwordHash(password);
  const result = db.transaction(() => {
    if (
      !db.run(
        "UPDATE devices SET pairing_hash=NULL,owner_hash=? WHERE id=? AND pairing_hash=?",
        hash,
        id,
        device.pairing_hash,
      ).changes
    )
      return null;
    // A locally provisioned legacy sensor retains its trips on its first secure pairing.
    db.run(
      `INSERT INTO users(number_plate,phone_number,arduino_id) VALUES (?,?,?)
      ON CONFLICT(arduino_id) DO UPDATE SET number_plate=excluded.number_plate,phone_number=excluded.phone_number`,
      plate,
      phone,
      id,
    );
    return db.get("SELECT * FROM users WHERE arduino_id=?", id);
  });
  return result ? session(res, result) : deny(res);
});
app.post("/api/users/login", async (req, res) => {
  const user = db.get(
    "SELECT u.*,d.owner_hash FROM users u JOIN devices d ON d.id=u.arduino_id WHERE d.id=?",
    clean(req.body?.arduinoId),
  );
  if (
    !validPassword(req.body?.password) ||
    !user?.owner_hash ||
    !(await verifyPassword(req.body.password, user.owner_hash))
  )
    return deny(res);
  if (app.locals.localDemo === user.arduino_id && !req.body.demoCity) await demoDrives.get(user.arduino_id).play(null, true);
  return session(res, user);
});

function activeTrip(userId) {
  db.run("INSERT OR IGNORE INTO trips(user_id) VALUES (?)", userId);
  return db.get("SELECT id FROM trips WHERE user_id=? AND is_active=1", userId)
    .id;
}

function readSimulation(value) {
  if (
    !value ||
    !Number.isFinite(value.speedKmh) ||
    value.speedKmh < 0 ||
    value.speedKmh > 250
  )
    return null;
  const s = value.signal;
  const valid =
    s &&
    Number.isFinite(s.lat) &&
    Math.abs(s.lat) <= 90 &&
    Number.isFinite(s.lng) &&
    Math.abs(s.lng) <= 180 &&
    ["red", "amber", "green"].includes(s.phase) &&
    ["mapped", "generated"].includes(s.locationSource) &&
    ["observed", "simulated"].includes(s.phaseSource) &&
    Number.isFinite(s.metres) &&
    s.metres >= 0;
  return {
    speedKmh: value.speedKmh,
    waiting: value.waiting === true,
    signal: valid
      ? {
          lat: s.lat,
          lng: s.lng,
          phase: s.phase,
          locationSource: s.locationSource,
          phaseSource: s.phaseSource,
          metres: s.metres,
        }
      : null,
  };
}
function recordLocation(ctx) {
  const { tripId, lat, lng, level, stamp, simulation } = ctx;
  const { lastInsertRowid: id } = db.run(
    "INSERT INTO location_updates(trip_id,lat,lng,traffic_level,timestamp,simulation) VALUES (?,?,?,?,?,?)",
    tripId,
    lat,
    lng,
    level,
    stamp,
    simulation ? JSON.stringify(simulation) : null,
  );
  const first = db.get(
    "SELECT lat,lng FROM location_updates WHERE trip_id=? ORDER BY timestamp,id LIMIT 1",
    tripId,
  );
  const last = db.get(
    "SELECT lat,lng FROM location_updates WHERE trip_id=? ORDER BY timestamp DESC,id DESC LIMIT 1",
    tripId,
  );
  db.run(
    "UPDATE trips SET start_lat=?,start_lng=?,end_lat=?,end_lng=? WHERE id=?",
    first.lat,
    first.lng,
    last.lat,
    last.lng,
    tripId,
  );
  return {
    tripId,
    id,
    lat,
    lng,
    traffic_level: level,
    timestamp: stamp,
    simulation,
  };
}

function recordHorn({ tripId, lat, lng, stamp }) {
  const location = db.get(
    `SELECT traffic_level FROM location_updates WHERE trip_id=? AND timestamp<=?
    AND julianday(timestamp)>=julianday(?)-30.0/86400 ORDER BY timestamp DESC,id DESC LIMIT 1`,
    tripId,
    stamp,
    stamp,
  );
  const level = location?.traffic_level || "unknown";
  const previous = db.get(
    "SELECT count(*) AS n FROM horn_events WHERE trip_id=? AND julianday(timestamp)>=julianday(?)-?/86400.0 AND timestamp<=?",
    tripId,
    stamp,
    WINDOW_SECONDS,
    stamp,
  ).n;
  const flag = classifyHorn(previous + 1);
  const { lastInsertRowid: id } = db.run(
    `INSERT INTO horn_events(trip_id,lat,lng,timestamp,window_count,window_seconds,traffic_level)
    VALUES (?,?,?,?,?,?,?)`,
    tripId,
    lat,
    lng,
    stamp,
    flag.window_count,
    flag.window_seconds,
    level,
  );
  db.run(
    "UPDATE trips SET total_horns=total_horns+1,repeated_horns=repeated_horns+? WHERE id=?",
    Number(flag.repeated),
    tripId,
  );
  const totals = db.get(
    "SELECT total_horns,repeated_horns FROM trips WHERE id=?",
    tripId,
  );
  return {
    tripId,
    ...totals,
    event: {
      id,
      trip_id: tripId,
      lat,
      lng,
      timestamp: stamp,
      traffic_level: level,
      ...flag,
    },
  };
}

for (const kind of ["location", "horns"]) {
  app.post("/api/" + kind, async (req, res) => {
    const { arduinoId, lat, lng, eventId } = req.body || {};
    if (!arduinoId) return res.status(400).json({ error: "Missing arduinoId" });
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    )
      return res
        .status(400)
        .json({ error: "Invalid or missing lat/lng coordinates" });
    const device = db.get("SELECT * FROM devices WHERE id=?", clean(arduinoId));
    if (!matches(req.get("X-Device-Key"), device?.device_hash))
      return deny(res);
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(clean(eventId)))
      return res.status(400).json({ error: "A unique eventId is required" });
    const user = db.get("SELECT id FROM users WHERE arduino_id=?", arduinoId);
    if (!user) return res.status(409).json({ error: "Pair the sensor first" });
    const receipt = () =>
      db.get(
        "SELECT result FROM receipts WHERE device=? AND kind=? AND event_id=?",
        arduinoId,
        kind,
        eventId,
      );
    const prior = receipt();
    if (prior) return res.json(JSON.parse(prior.result));
    const tripId = db.transaction(() => activeTrip(user.id));
    const stamp = new Date().toISOString().replace("T", " ").replace("Z", "");
    const level =
      kind === "location" ? await traffic.getTrafficLevel(lat, lng) : null;
    let fresh = false;
    const payload = db.transaction(() => {
      const existing = receipt();
      if (existing) return JSON.parse(existing.result);
      const context = {
        tripId,
        lat,
        lng,
        stamp,
        level,
        simulation: readSimulation(req.body.simulation),
      };
      const result = {
        success: true,
        ...(kind === "location"
          ? recordLocation(context)
          : recordHorn(context)),
      };
      db.run(
        "INSERT INTO receipts VALUES (?,?,?,?)",
        arduinoId,
        kind,
        eventId,
        JSON.stringify(result),
      );
      fresh = true;
      return result;
    });
    if (fresh)
      io.to(arduinoId).emit(
        kind === "location" ? "location:update" : "horn:new",
        payload,
      );
    res.json(payload);
  });
}

function finishTrip(userId, arduinoId) {
  const result = db.run(
    "UPDATE trips SET is_active=0,end_time=CURRENT_TIMESTAMP WHERE user_id=? AND is_active=1", userId
  );
  if (result.changes) io.to(arduinoId).emit("trip:ended", { arduinoId });
}
app.post("/api/trips/end", requireAuth, async (req, res) => {
  if (req.body?.arduinoId !== req.user.arduinoId) return res.sendStatus(403);
  if (demoDrives.get(req.user.arduinoId)) await demoDrives.get(req.user.arduinoId).stop();
  else finishTrip(req.user.userId, req.user.arduinoId);
  res.json({ success: true });
});
function details(trip, live) {
  const path = db.all(
    "SELECT * FROM location_updates WHERE trip_id=? ORDER BY timestamp,id",
    trip.id,
  );
  const events = db.all(
    "SELECT * FROM horn_events WHERE trip_id=? ORDER BY timestamp DESC,id DESC" +
      (live ? " LIMIT 10" : ""),
    trip.id,
  );
  return {
    ...trip,
    path: path.map((p) => ({
      ...p,
      simulation: p.simulation ? JSON.parse(p.simulation) : null,
    })),
    [live ? "recentEvents" : "hornEvents"]: events,
  };
}
app.get(
  "/api/users/:arduinoId/dashboard",
  requireAuth,
  requireMatchingUser,
  (req, res) => {
    const user = db.get(
      "SELECT number_plate AS numberPlate,phone_number AS phoneNumber FROM users WHERE id=?",
      req.user.userId,
    );
    if (!user) return res.sendStatus(404);
    const trip = db.get(
      "SELECT * FROM trips WHERE user_id=? AND is_active=1",
      req.user.userId,
    );
    res.json({
      user,
      activeTrip: trip ? details(trip, true) : null,
      trafficSource: traffic.label,
      demo: demoDrives.get(req.user.arduinoId)?.status() || null,
    });
  },
);
app.get(
  "/api/users/:arduinoId/history",
  requireAuth,
  requireMatchingUser,
  (req, res) => {
    res.json(
      db.all(
        "SELECT * FROM trips WHERE user_id=? AND is_active=0 ORDER BY start_time DESC,id DESC",
        req.user.userId,
      ),
    );
  },
);
app.get("/api/trips/:tripId", requireAuth, (req, res) => {
  const trip = db.get("SELECT * FROM trips WHERE id=?", req.params.tripId);
  if (!trip) return res.sendStatus(404);
  if (trip.user_id !== req.user.userId) return res.sendStatus(403);
  res.json(details(trip, false));
});
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (String(err.message).includes("UNIQUE constraint"))
    return res.status(409).json({ error: "Vehicle already paired" });
  res.status(err.status || 500).json({
    error:
      err.status === 400 ? "Invalid request" : "Request could not be completed",
  });
});
const demoDrives = require("./demoDrives").installDemoDrives(app, server, finishTrip);
if (require.main === module) server.listen(process.env.PORT || 3001);
module.exports = { app, server, io, finishTrip, demoDrives };
