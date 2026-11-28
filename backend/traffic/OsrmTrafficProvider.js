const TrafficProvider = require('./TrafficProvider');
const http = require('http');
const https = require('https');

/**
 * OsrmTrafficProvider
 * Uses an OSRM routing engine instance to estimate traffic speed/congestion
 * on arbitrary road segments across any city or country.
 */
class OsrmTrafficProvider extends TrafficProvider {
  constructor(options = {}) {
    super();
    this.baseUrl = options.baseUrl || process.env.OSRM_BASE_URL || 'https://router.project-osrm.org';
    this.timeoutMs = options.timeoutMs || parseInt(process.env.OSRM_TIMEOUT_MS, 10) || 2500;
  }

  /**
   * Estimates traffic level using OSRM segment route travel time and speed.
   * @param {number} lat - Latitude
   * @param {number} lng - Longitude
   * @param {number|Date} [timestamp]
   * @returns {Promise<'none'|'medium'|'high'|'unknown'>}
   */
  async getTrafficLevel(lat, lng, timestamp = Date.now()) {
    try {
      // Create a small reference segment (~100m offset) to sample road speed
      const offsetLat = lat + (lat > 89.9992 ? -0.0008 : 0.0008);
      const offsetLng = (lng + 0.0008 + 540) % 360 - 180;
      
      const path = `/route/v1/driving/${lng},${lat};${offsetLng},${offsetLat}?overview=false`;
      const url = `${this.baseUrl}${path}`;

      const data = await this._fetchJson(url);
      if (data && data.routes && data.routes.length > 0) {
        const { distance, duration } = data.routes[0]; // distance in meters, duration in seconds
        
        if (duration > 0 && distance > 0) {
          const speedKmh = (distance / duration) * 3.6;
          
          if (speedKmh < 15) {
            return 'high';
          }
          if (speedKmh < 35) {
            return 'medium';
          }
          return 'none';
        }
      }

      return 'unknown';
    } catch (err) {
      // Graceful fallback to avoid crashing or stalling on network errors / rate limits
      return 'unknown';
    }
  }

  /**
   * Helper to make HTTP/HTTPS request with timeout
   */
  _fetchJson(url) {
    return new Promise((resolve, reject) => {
      const isHttps = url.startsWith('https:');
      const client = isHttps ? https : http;

      const req = client.get(url, { timeout: this.timeoutMs }, (res) => {
        let rawData = '';
        res.on('data', (chunk) => rawData += chunk);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(rawData);
            resolve(parsed);
          } catch (e) {
            reject(new Error(`Failed to parse OSRM response: ${e.message}`));
          }
        });
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error('OSRM request timed out'));
      });

      req.on('error', (err) => {
        reject(err);
      });
    });
  }
}

module.exports = OsrmTrafficProvider;
