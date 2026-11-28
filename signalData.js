const fs = require("node:fs");
const path = require("node:path");
const { projectSignals } = require("./driveModel");
const { presets } = require("./simulationRoute");
const { hamburgSignals } = require("./hamburgSignals");
const chunk = 750;
const validNode = (n) =>
  Number.isFinite(n?.lat) &&
  Math.abs(n.lat) <= 90 &&
  Number.isFinite(n.lng) &&
  Math.abs(n.lng) <= 180;
async function nearbyNodes(road, start, end) {
  const shape = [];
  for (let d = start; d < end; d += 30) {
    const p = road.at(d);
    shape.push(p.lat.toFixed(6), p.lng.toFixed(6));
  }
  const p = road.at(end);
  shape.push(p.lat.toFixed(6), p.lng.toFixed(6));
  const query =
    '[out:json][timeout:5];node["highway"="traffic_signals"](around:25,' +
    shape.join(",") +
    ");out body;";
  const url = new URL(
    process.env.OVERPASS_URL || "https://overpass-api.de/api/interpreter",
  );
  url.searchParams.set("data", query);
  const r = await fetch(url, { signal: AbortSignal.timeout(3500) });
  if (!r.ok) throw Error("Map lookup unavailable");
  const data = await r.json();
  return data.elements
    .map((n) => ({ id: n.id, lat: n.lat, lng: n.lon }))
    .filter(validNode);
}
function signalsFor(road, name, bindings = [], random = Math.random) {
  const chunks = new Map(),
    pending = new Map(),
    states = new Map();
  const snapshots = path.join(
    __dirname,
    "routes",
    path.basename(name) + ".signals.json",
  );
  const cached =
    presets.includes(name) &&
    fs.existsSync(snapshots)
      ? JSON.parse(fs.readFileSync(snapshots, "utf8"))
      : null;
  // Optional direction-specific Hamburg streams are supplied with a route.
  const configured = bindings.filter(
    (n) =>
      validNode(n) &&
      Number.isSafeInteger(n.hamburgStream) &&
      n.hamburgStream > 0,
  );
  async function load(index) {
    if (chunks.has(index) || index * chunk >= road.length) return;
    if (pending.has(index)) return pending.get(index);
    const promise = (async () => {
      const start = index * chunk,
        end = Math.min(start + chunk, road.length);
      const fixed = projectSignals(road, configured, start, end);
      const discovered = fixed.length
        ? Promise.resolve([])
        : hamburgSignals(road, start, end).catch(() => []);
      let nodes = fixed.length ? [] : cached;
      if (nodes === cached && cached && !projectSignals(road, cached, start, end).length) nodes = null;
      if (!nodes) {
        try {
          nodes = await nearbyNodes(road, start, end);
        } catch {
          nodes = [];
        }
      }
      const bound = fixed.length
        ? fixed
        : projectSignals(road, await discovered, start, end);
      let signals = projectSignals(road, nodes, start, end).filter(
        (s) => !bound.some((b) => Math.abs(b.at - s.at) < 30),
      );
      signals.push(...bound);
      if (!signals.length && end - start > 10) {
        for (
          let at = start + Math.min(45 + random()*105, (end - start) * (0.26 + random()*0.4));
          at < end - 2;
          at += 180 + random()*260
        )
          signals.push({ ...road.at(at), at, locationSource: "generated" });
      }
      chunks.set(
        index,
        signals.sort((a, b) => a.at - b.at),
      );
    })();
    pending.set(index, promise);
    try {
      await promise;
    } finally {
      pending.delete(index);
    }
  }
  function observed(signal) {
    if (!signal.hamburgStream) return null;
    const id = signal.hamburgStream,
      now = Date.now();
    let state = states.get(id);
    if (!state) {
      state = { last: 0 };
      states.set(id, state);
    }
    if (now - state.last > 3000 && !state.pending) {
      state.last = now;
      state.pending = true;
      const url =
        "https://tld.iot.hamburg.de/v1.1/Datastreams(" +
        id +
        ")/Observations?$orderby=phenomenonTime%20desc&$top=1";
      fetch(url, { signal: AbortSignal.timeout(2500) })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const sample = data?.value?.[0];
          state.time = Date.parse(sample?.phenomenonTime);
          state.phase = { 1: "red", 2: "amber", 3: "green", 4: "red" }[
            sample?.result
          ];
        })
        .catch(() => {})
        .finally(() => {
          state.pending = false;
        });
    }
    return state.time <= now && now - state.time < 10000
      ? state.phase || null
      : null;
  }
  return {
    load,
    observed,
    near(d) {
      const i = Math.floor(d / chunk);
      if (d % chunk > chunk - 160) void load(i + 1);
      return [...(chunks.get(i) || []), ...(chunks.get(i + 1) || [])];
    },
  };
}
module.exports = { signalsFor };
