// Use the nearest world copy when a trip crosses the map's ±180° seam.
export function nearestLongitude(lng, reference) {
  return lng + 360 * Math.round((reference - lng) / 360);
}
export function unwrapTrack(points) {
  let previous = points[0]?.lng;
  return points.map(point => {
    previous = nearestLongitude(point.lng, previous);
    return {...point, lng:previous};
  });
}
