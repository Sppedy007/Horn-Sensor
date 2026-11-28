/**
 * Base TrafficProvider interface / abstract class
 */
class TrafficProvider {
  /**
   * Determine the traffic level for a given coordinate and timestamp.
   * @param {number} lat - Latitude
   * @param {number} lng - Longitude
   * @param {number|Date} [timestamp] - Optional timestamp
   * @returns {Promise<'none'|'medium'|'high'>}
   */
  async getTrafficLevel(lat, lng, timestamp = Date.now()) {
    throw new Error('getTrafficLevel must be implemented by subclass');
  }
}

module.exports = TrafficProvider;
