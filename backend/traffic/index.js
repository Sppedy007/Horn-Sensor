const MockTrafficProvider = require('./MockTrafficProvider');
const OsrmTrafficProvider = require('./OsrmTrafficProvider');

/**
 * Creates and returns the active TrafficProvider based on configuration.
 * @param {string} [providerType] - 'mock' or 'osrm' (defaults to process.env.TRAFFIC_PROVIDER or 'off')
 * @returns {import('./TrafficProvider')}
 */
function createTrafficProvider(providerType = process.env.TRAFFIC_PROVIDER) {
  const normalized = (providerType || 'off').toLowerCase().trim();

  switch (normalized) {
    case 'osrm':
      return Object.assign(new OsrmTrafficProvider(), {label:'Routing estimate'});
    case 'mock':
      return Object.assign(new MockTrafficProvider(), {label:'Simulated traffic'});
    default:
      return {label:'Traffic unavailable', async getTrafficLevel(){return 'unknown';}};
  }
}

// Export default singleton instance as well as factory
const defaultProvider = createTrafficProvider();

module.exports = {
  createTrafficProvider,
  defaultProvider,
  MockTrafficProvider,
  OsrmTrafficProvider
};
