const http = require('http');

const ARDUINO_ID = 'ARD-9988X';

// Precise waypoints along Shivaji Road, Pune.
const route = [
  { lat: 18.520556, lng: 73.855364 }, // Start near Shaniwar Wada
  { lat: 18.518861, lng: 73.855394 }, // Moving South
  { lat: 18.516481, lng: 73.855492 }, // Dagdusheth Halwai area
  { lat: 18.514030, lng: 73.855653 }, // Further South
  { lat: 18.511545, lng: 73.855728 }, // End of segment
];

let currentRouteIndex = 0;
let progressToNextPoint = 0.0; 

let currentLat = route[0].lat;
let currentLng = route[0].lng;

// --- HTTP Request Helper ---
const sendRequest = (path, payload, label) => {
  const data = JSON.stringify(payload);
  const options = {
    hostname: 'localhost',
    port: 3001,
    path: path,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }
  };

  const req = http.request(options, (res) => {
    let responseBody = '';
    res.on('data', (chunk) => responseBody += chunk);
    res.on('end', () => {
      // Uncomment below to debug location updates
      // if (path !== '/api/location') console.log(`${label} response: ${responseBody}`);
    });
  });

  req.on('error', (error) => {
    console.error(`Error sending ${label}. Is server running?`, error.message);
  });

  req.write(data);
  req.end();
};

const sendLocationUpdate = () => {
  sendRequest('/api/location', {
    arduinoId: ARDUINO_ID,
    lat: currentLat,
    lng: currentLng
  }, 'Location');
};

const sendHornEvent = () => {
  console.log(`Horn sent at [${currentLat.toFixed(5)}, ${currentLng.toFixed(5)}]`);
  sendRequest('/api/horns', {
    arduinoId: ARDUINO_ID,
    lat: currentLat,
    lng: currentLng
  }, 'Horn');
};

const simulateDriving = () => {
  console.log('--- Starting Precise Arduino Simulation ---');
  console.log(`Arduino ID: ${ARDUINO_ID}`);
  
  // Send location update every 1 second
  setInterval(() => {
    const currentPoint = route[currentRouteIndex];
    const nextPoint = route[(currentRouteIndex + 1) % route.length];
    
    // Move 10% towards the next point every second
    progressToNextPoint += 0.1;
    
    if (progressToNextPoint >= 1.0) {
      progressToNextPoint = 0;
      currentRouteIndex = (currentRouteIndex + 1) % route.length;
    }

    currentLat = currentPoint.lat + (nextPoint.lat - currentPoint.lat) * progressToNextPoint;
    currentLng = currentPoint.lng + (nextPoint.lng - currentPoint.lng) * progressToNextPoint;
    
    sendLocationUpdate();
  }, 1000);

  // Normal random horn press every 10-20 seconds
  setInterval(() => {
    if (Math.random() > 0.5) {
      console.log('Normal horn press');
      sendHornEvent();
    }
  }, 15000);

  // Trigger a spam event every 45 seconds
  setInterval(() => {
    console.log('--- Triggering SPAM mode ---');
    for (let i = 0; i < 8; i++) {
      setTimeout(() => {
        sendHornEvent();
      }, i * 300); // 300ms apart
    }
  }, 45000);
};

simulateDriving();
