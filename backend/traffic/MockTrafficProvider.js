const TrafficProvider = require('./TrafficProvider');
// A time-driven demo cycle independent of the vehicle's country or coordinates.
class MockTrafficProvider extends TrafficProvider {
  async getTrafficLevel(lat, lng, timestamp = Date.now()) {
    const phase = Math.floor(Number(timestamp) / 20000);
    return ['none', 'medium', 'high'][((phase % 3) + 3) % 3];
  }
}
module.exports = MockTrafficProvider;
