const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'hornsensor.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database', err.message);
  } else {
    console.log('Connected to the SQLite database.');
    
    db.serialize(() => {
      db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        number_plate TEXT UNIQUE NOT NULL,
        phone_number TEXT NOT NULL,
        arduino_id TEXT UNIQUE NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      db.run(`CREATE TABLE IF NOT EXISTS trips (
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

      db.run(`CREATE TABLE IF NOT EXISTS location_updates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        trip_id INTEGER,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        lat REAL,
        lng REAL,
        traffic_level TEXT, -- 'none', 'medium', 'high'
        FOREIGN KEY(trip_id) REFERENCES trips(id)
      )`);

      db.run(`CREATE TABLE IF NOT EXISTS horn_events (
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
    });
  }
});

module.exports = db;
