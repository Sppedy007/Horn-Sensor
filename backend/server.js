const express = require('express');
const cors = require('cors');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

// Mock Traffic Service
// Returns 'high', 'medium', or 'none'
const getTrafficLevel = () => {
  const rand = Math.random();
  if (rand > 0.8) return 'high';
  if (rand > 0.5) return 'medium';
  return 'none';
};

// Ensure an active trip exists for a user
const getOrCreateActiveTrip = (userId, callback) => {
  db.get('SELECT id FROM trips WHERE user_id = ? AND is_active = 1', [userId], (err, trip) => {
    if (err) return callback(err);
    if (trip) return callback(null, trip.id);

    // Create new trip
    db.run('INSERT INTO trips (user_id) VALUES (?)', [userId], function (err) {
      if (err) return callback(err);
      callback(null, this.lastID);
    });
  });
};

// 1. Register User
app.post('/api/users/register', (req, res) => {
  const { numberPlate, phoneNumber, arduinoId } = req.body;
  if (!numberPlate || !phoneNumber || !arduinoId) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const stmt = db.prepare('INSERT INTO users (number_plate, phone_number, arduino_id) VALUES (?, ?, ?)');
  stmt.run([numberPlate, phoneNumber, arduinoId], function (err) {
    if (err) {
      if (err.message.includes('UNIQUE constraint failed')) {
        return res.status(400).json({ error: 'Number plate or Arduino ID already registered' });
      }
      return res.status(500).json({ error: err.message });
    }
    res.json({ message: 'User registered successfully', userId: this.lastID });
  });
});

// 2. Continuous Location Update
app.post('/api/location', (req, res) => {
  const { arduinoId, lat, lng } = req.body;
  if (!arduinoId) return res.status(400).json({ error: 'Missing arduinoId' });

  db.get('SELECT id FROM users WHERE arduino_id = ?', [arduinoId], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'User not found' });

    getOrCreateActiveTrip(user.id, (err, tripId) => {
      if (err) return res.status(500).json({ error: err.message });

      const trafficLevel = getTrafficLevel();
      db.run(
        'INSERT INTO location_updates (trip_id, lat, lng, traffic_level) VALUES (?, ?, ?, ?)',
        [tripId, lat, lng, trafficLevel],
        function (err) {
          if (err) return res.status(500).json({ error: err.message });
          
          // Update trip start_lat/lng if not set, or update end_lat/lng
          db.run(`
            UPDATE trips SET 
              start_lat = COALESCE(start_lat, ?), start_lng = COALESCE(start_lng, ?),
              end_lat = ?, end_lng = ?
            WHERE id = ?`, 
            [lat, lng, lat, lng, tripId]
          );

          res.json({ success: true, tripId, trafficLevel });
        }
      );
    });
  });
});

// 3. Arduino Horn Ingestion
app.post('/api/horns', (req, res) => {
  const { arduinoId, lat, lng } = req.body;
  if (!arduinoId) return res.status(400).json({ error: 'Missing arduinoId' });

  db.get('SELECT id FROM users WHERE arduino_id = ?', [arduinoId], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'User/Arduino not found' });

    getOrCreateActiveTrip(user.id, (err, tripId) => {
      if (err) return res.status(500).json({ error: err.message });

      // Find the most recent traffic level from location updates for this trip
      db.get('SELECT traffic_level FROM location_updates WHERE trip_id = ? ORDER BY timestamp DESC LIMIT 1', [tripId], (err, locRow) => {
        const trafficLevel = locRow ? locRow.traffic_level : 'none';
        const hasTraffic = trafficLevel === 'high' || trafficLevel === 'medium';
        
        // Check spamming: Count horns in the last 5 seconds for this trip
        db.get(
          "SELECT count(*) as count FROM horn_events WHERE trip_id = ? AND timestamp >= datetime('now', '-5 seconds')",
          [tripId],
          (err, row) => {
            if (err) return res.status(500).json({ error: err.message });
            
            const recentHorns = row.count;
            let isUnnecessary = false;
            let reason = '';

            if (hasTraffic) {
              if (recentHorns >= 7) {
                isUnnecessary = true;
                reason = 'Spamming in Traffic';
              }
            } else {
              if (recentHorns >= 3) {
                isUnnecessary = true;
                reason = 'Spamming (No Traffic)';
              } else {
                isUnnecessary = true;
                reason = 'No Traffic';
              }
            }

            db.run(
              'INSERT INTO horn_events (trip_id, lat, lng, has_traffic, is_unnecessary, reason) VALUES (?, ?, ?, ?, ?, ?)',
              [tripId, lat, lng, hasTraffic ? 1 : 0, isUnnecessary ? 1 : 0, reason],
              function (err) {
                if (err) return res.status(500).json({ error: err.message });
                
                // Update total/unnecessary horn counts on the trip
                db.run(`UPDATE trips SET total_horns = total_horns + 1, unnecessary_horns = unnecessary_horns + ? WHERE id = ?`, 
                  [isUnnecessary ? 1 : 0, tripId]);

                res.json({ success: true, isUnnecessary, reason, trafficLevel });
              }
            );
          }
        );
      });
    });
  });
});

// 4. End Journey
app.post('/api/trips/end', (req, res) => {
  const { arduinoId } = req.body;
  
  db.get('SELECT id FROM users WHERE arduino_id = ?', [arduinoId], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'User not found' });

    db.run("UPDATE trips SET is_active = 0, end_time = datetime('now') WHERE user_id = ? AND is_active = 1", [user.id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Journey ended successfully.' });
    });
  });
});

// 5. Dashboard Data (Active Trip only)
app.get('/api/users/:arduinoId/dashboard', (req, res) => {
  const { arduinoId } = req.params;

  db.get('SELECT * FROM users WHERE arduino_id = ?', [arduinoId], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'User not found' });

    db.get('SELECT * FROM trips WHERE user_id = ? AND is_active = 1', [user.id], (err, activeTrip) => {
      if (err) return res.status(500).json({ error: err.message });

      if (!activeTrip) {
        return res.json({
          user: { numberPlate: user.number_plate, phoneNumber: user.phone_number },
          activeTrip: null
        });
      }

      db.all('SELECT * FROM location_updates WHERE trip_id = ? ORDER BY timestamp ASC', [activeTrip.id], (err, path) => {
        db.all('SELECT * FROM horn_events WHERE trip_id = ? ORDER BY timestamp DESC LIMIT 10', [activeTrip.id], (err, recentEvents) => {
          res.json({
            user: { numberPlate: user.number_plate, phoneNumber: user.phone_number },
            activeTrip: {
              ...activeTrip,
              path: path || [],
              recentEvents: recentEvents || []
            }
          });
        });
      });
    });
  });
});

// 6. History Data (All past trips)
app.get('/api/users/:arduinoId/history', (req, res) => {
  const { arduinoId } = req.params;

  db.get('SELECT id FROM users WHERE arduino_id = ?', [arduinoId], (err, user) => {
    if (err || !user) return res.status(404).json({ error: 'User not found' });

    db.all('SELECT * FROM trips WHERE user_id = ? AND is_active = 0 ORDER BY start_time DESC', [user.id], (err, trips) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(trips || []);
    });
  });
});

// 7. Specific Trip Details
app.get('/api/trips/:tripId', (req, res) => {
  const { tripId } = req.params;

  db.get('SELECT * FROM trips WHERE id = ?', [tripId], (err, trip) => {
    if (err || !trip) return res.status(404).json({ error: 'Trip not found' });

    db.all('SELECT * FROM location_updates WHERE trip_id = ? ORDER BY timestamp ASC', [tripId], (err, path) => {
      db.all('SELECT * FROM horn_events WHERE trip_id = ? ORDER BY timestamp DESC', [tripId], (err, horns) => {
        res.json({
          ...trip,
          path: path || [],
          hornEvents: horns || []
        });
      });
    });
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
