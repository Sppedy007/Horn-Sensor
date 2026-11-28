/**
 * Color mapping for traffic levels
 * @param {'high'|'medium'|'none'|string} level
 * @returns {string} hex color
 */
export const getTrafficColor = (level) => {
  if (level === 'unknown') return '#9daebf';
  if (level === 'high') return '#ff827e'; // Red
  if (level === 'medium') return '#ffc46f'; // Amber
  return '#59dcf0'; // Cyan
};

/**
 * Builds continuous colored polylines grouped by traffic_level along a route.
 * Overlaps boundary points between segments to prevent visual gaps on map polylines.
 *
 * @param {Array<{lat: number, lng: number, traffic_level: string}>} path
 * @returns {Array<{positions: Array<[number, number]>, traffic: string}>}
 */
export const buildTrafficSegments = (path = []) => {
  if (!path || path.length === 0) return [];

  const segments = [];
  let currentSegment = [[path[0].lat, path[0].lng]];
  let currentTraffic = path[0].traffic_level || 'none';

  for (let i = 1; i < path.length; i++) {
    const pt = path[i];
    const ptTraffic = pt.traffic_level || 'none';

    if (ptTraffic !== currentTraffic) {
      // Overlap the boundary connection point to ensure seamless lines on Leaflet
      currentSegment.push([pt.lat, pt.lng]);
      segments.push({ positions: currentSegment, traffic: currentTraffic });
      currentSegment = [[pt.lat, pt.lng]];
      currentTraffic = ptTraffic;
    } else {
      currentSegment.push([pt.lat, pt.lng]);
    }
  }

  segments.push({ positions: currentSegment, traffic: currentTraffic });
  return segments;
};
