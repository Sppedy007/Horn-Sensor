require("dotenv").config({ quiet: true });
const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");
const db = new DatabaseSync(
  process.env.DB_PATH || path.join(__dirname, "hornsensor.db"),
);
db.exec("PRAGMA busy_timeout=5000");
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
// Plate labels can repeat across issuing jurisdictions. Sensor IDs identify vehicles.
const userColumns = `id INTEGER PRIMARY KEY AUTOINCREMENT,
  number_plate TEXT NOT NULL, phone_number TEXT NOT NULL,
  arduino_id TEXT UNIQUE NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP`;
db.exec("PRAGMA foreign_keys=OFF");
transaction(() => {
  db.exec(`CREATE TABLE IF NOT EXISTS users (${userColumns})`);
  const legacyPlateIndex = db
    .prepare(
      `SELECT 1 FROM pragma_index_list('users') AS idx
    JOIN pragma_index_info(idx.name) AS col WHERE idx."unique"=1 AND col.name='number_plate'`,
    )
    .get();
  if (legacyPlateIndex) {
    db.exec(`CREATE TABLE users_global (${userColumns});
      INSERT INTO users_global SELECT id,number_plate,phone_number,arduino_id,created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_global RENAME TO users;`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS trips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      is_active BOOLEAN DEFAULT 1,
      start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      end_time DATETIME,
      start_lat REAL,
      start_lng REAL,
      end_lat REAL,
      end_lng REAL,
      total_horns INTEGER DEFAULT 0,
      unnecessary_horns INTEGER DEFAULT 0,
      FOREIGN KEY(user_id) REFERENCES users(id)
    )`);

  db.exec(`CREATE TABLE IF NOT EXISTS location_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trip_id INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      lat REAL,
      lng REAL,
      traffic_level TEXT, -- 'none', 'medium', 'high'
      FOREIGN KEY(trip_id) REFERENCES trips(id)
    )`);

  if (
    !db
      .prepare("PRAGMA table_info(location_updates)")
      .all()
      .some((c) => c.name === "simulation")
  )
    db.exec("ALTER TABLE location_updates ADD COLUMN simulation TEXT");
  db.exec(`CREATE TABLE IF NOT EXISTS horn_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trip_id INTEGER,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      lat REAL,
      lng REAL,
      has_traffic BOOLEAN,
      is_unnecessary BOOLEAN,
      reason TEXT,
      FOREIGN KEY(trip_id) REFERENCES trips(id)
    )`);
  db.exec(`CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY, device_hash TEXT NOT NULL, pairing_hash TEXT, owner_hash TEXT
  );
  CREATE TABLE IF NOT EXISTS receipts (
    device TEXT, kind TEXT, event_id TEXT, result TEXT NOT NULL,
    PRIMARY KEY (device, kind, event_id)
  );
  CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
  UPDATE trips SET is_active=0, end_time=COALESCE(end_time,start_time)
    WHERE is_active=1 AND id NOT IN (SELECT MAX(id) FROM trips WHERE is_active=1 GROUP BY user_id);
  CREATE UNIQUE INDEX IF NOT EXISTS one_active_trip ON trips(user_id) WHERE is_active=1;
  CREATE INDEX IF NOT EXISTS location_by_trip ON location_updates(trip_id,timestamp,id);
  CREATE INDEX IF NOT EXISTS horns_by_trip ON horn_events(trip_id,timestamp,id);`);
  if (
    !db
      .prepare("PRAGMA table_info(horn_events)")
      .all()
      .some((col) => col.name === "window_count")
  ) {
    db.exec("ALTER TABLE horn_events ADD COLUMN window_count INTEGER");
    db.exec("ALTER TABLE horn_events ADD COLUMN traffic_level TEXT");
    db.exec("ALTER TABLE horn_events ADD COLUMN window_seconds INTEGER");
    db.exec(
      "ALTER TABLE trips ADD COLUMN repeated_horns INTEGER NOT NULL DEFAULT 0",
    );
    db.exec(`UPDATE horn_events AS e SET window_seconds=5, traffic_level='unknown',
      window_count=(SELECT COUNT(*) FROM horn_events AS h WHERE h.trip_id=e.trip_id
      AND h.timestamp>=datetime(e.timestamp,'-5 seconds')
      AND (h.timestamp<e.timestamp OR (h.timestamp=e.timestamp AND h.id<=e.id)));
      UPDATE trips SET repeated_horns=(SELECT COUNT(*) FROM horn_events
      WHERE trip_id=trips.id AND window_count>=3);`);
  }
});
db.exec("PRAGMA foreign_keys=ON");
const get = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
module.exports = { get, all, run, transaction };
