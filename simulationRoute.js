const { readFileSync } = require("node:fs");
const path = require("node:path");
const { track } = require("./driveModel");
const presets = [
  "london",
  "tokyo",
  "nairobi",
  "sydney",
  "bogota",
  "hamburg",
  "mumbai",
];
function loadRoute(input, { vary = false, random = Math.random } = {}) {
  const name =
    input || presets[require("node:crypto").randomInt(presets.length)];
  const filename = presets.includes(name)
    ? path.join(__dirname, "routes", name + ".geojson")
    : name;
  let file = JSON.parse(readFileSync(filename, "utf8"));
  if (vary && presets.includes(name)) {
    const alternatives = JSON.parse(
      readFileSync(
        path.join(__dirname, "routes", "alternatives", name + ".json"),
        "utf8",
      ),
    );
    const corridors = [file, ...alternatives];
    file = corridors[Math.floor(random() * corridors.length)];
  }
  const geometry = file.type === "Feature" ? file.geometry : file;
  if (geometry?.type !== "LineString")
    throw Error("Supply a GeoJSON LineString or LineString Feature.");
  const coordinates = geometry.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2)
    throw Error("Supply at least two waypoints.");
  const points = coordinates.map((point) => {
    if (
      !Array.isArray(point) ||
      !Number.isFinite(point[0]) ||
      !Number.isFinite(point[1]) ||
      Math.abs(point[0]) > 180 ||
      Math.abs(point[1]) > 90
    )
      throw Error("Invalid [longitude, latitude] waypoint.");
    return { lng: point[0], lat: point[1] };
  });
  if (vary && presets.includes(name)) {
    const road = track(points);
    const start = road.length * random() * 0.22;
    const end = start + (road.length - start) * (0.53 + 0.47 * random());
    const interior = points.filter(
      (_, i) => road.distances[i] > start && road.distances[i] < end,
    );
    points.splice(0, points.length, road.at(start), ...interior, road.at(end));
  }
  return {
    name,
    points,
    signalBindings: Array.isArray(file.properties?.signalBindings)
      ? file.properties.signalBindings
      : [],
  };
}
module.exports = { loadRoute, presets };
