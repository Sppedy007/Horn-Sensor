// Hamburg publishes direction-specific lane connections, including the movement across the junction.
const { projectSignals } = require("./driveModel");
async function hamburgSignals(road, start, end) {
  const mid = road.at((start + end) / 2);
  if (mid.lat < 53.39 || mid.lat > 53.76 || mid.lng < 9.7 || mid.lng > 10.34)
    return [];
  const box = [];
  for (let d = start; d < end; d += 20) box.push(road.at(d));
  box.push(road.at(end));
  const xs = box.map((p) => p.lng),
    ys = box.map((p) => p.lat);
  const west = Math.min(...xs) - 0.0002,
    east = Math.max(...xs) + 0.0002,
    south = Math.min(...ys) - 0.00015,
    north = Math.max(...ys) + 0.00015;
  const polygon = `POLYGON((${west} ${south},${east} ${south},${east} ${north},${west} ${north},${west} ${south}))`;
  const url = new URL("https://tld.iot.hamburg.de/v1.1/Datastreams");
  url.searchParams.set(
    "$filter",
    `properties/layerName eq 'primary_signal' and startswith(Thing/properties/laneType,'KFZ') and st_intersects(observedArea,geography'${polygon}')`,
  );
  url.searchParams.set("$expand", "Thing($expand=Locations)");
  url.searchParams.set("$select", "@iot.id,observedArea,properties");
  url.searchParams.set("$top", "100");
  const r = await fetch(url, { signal: AbortSignal.timeout(4500) });
  if (!r.ok) return [];
  const found = [];
  for (const stream of (await r.json()).value || []) {
    const lanes = stream.Thing?.Locations?.[0]?.location?.geometry?.coordinates;
    const movement = lanes?.[1],
      stop = stream.observedArea?.coordinates?.[0];
    if (!Array.isArray(movement) || movement.length < 2 || !Array.isArray(stop))
      continue;
    const anchor = ([lng, lat]) =>
      projectSignals(road, [{ lng, lat }], start, end)[0]?.at;
    const entry = anchor(movement[0]),
      exit = anchor(movement.at(-1)),
      line = anchor(stop);
    if (
      Number.isFinite(line) &&
      Number.isFinite(entry) &&
      Number.isFinite(exit) &&
      exit > entry + 5 &&
      Math.abs(line - entry) < 30
    )
      found.push({
        lat: stop[1],
        lng: stop[0],
        hamburgStream: stream["@iot.id"],
        group: stream.properties?.signalGroupID,
      });
  }
  // Multiple vehicle movements can share a stop line. Ignore conflicting groups.
  return found.filter(
    (s) =>
      !found.some(
        (other) =>
          other !== s &&
          Math.abs(s.lat - other.lat) < 0.00004 &&
          Math.abs(s.lng - other.lng) < 0.00006 &&
          (!s.group || s.group !== other.group),
      ),
  );
}
module.exports = { hamburgSignals };
