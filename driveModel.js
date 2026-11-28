// Distances are metres along the recorded route; coordinates remain on its geometry.
const radians = Math.PI / 180;
const wrap = (x) => ((x + 540) % 360) - 180;
function vector(a, b) {
  return [
    wrap(b.lng - a.lng) * 111195 * Math.cos(((a.lat + b.lat) * radians) / 2),
    (b.lat - a.lat) * 111195,
  ];
}
function track(points) {
  const distances = [0],
    turns = [];
  for (let i = 1; i < points.length; i++) {
    const v = vector(points[i - 1], points[i]);
    distances.push(distances[i - 1] + Math.hypot(...v));
    if (i + 1 < points.length) {
      const w = vector(points[i], points[i + 1]);
      const angle = Math.abs(
        Math.atan2(v[0] * w[1] - v[1] * w[0], v[0] * w[0] + v[1] * w[1]),
      );
      if (angle > 0.48)
        turns.push({ at: distances[i], speed: angle > 1.1 ? 3.8 : 6.5 });
    }
  }
  function at(d) {
    let lo = 1,
      hi = points.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (distances[mid] < d) lo = mid + 1;
      else hi = mid;
    }
    const a = points[lo - 1],
      b = points[lo];
    const f = Math.max(
      0,
      Math.min(
        1,
        (d - distances[lo - 1]) / (distances[lo] - distances[lo - 1] || 1),
      ),
    );
    return {
      lat: a.lat + (b.lat - a.lat) * f,
      lng: wrap(a.lng + wrap(b.lng - a.lng) * f),
    };
  }
  return { points, distances, turns, length: distances.at(-1), at };
}
function projectSignals(road, nodes, start = 0, end = road.length) {
  const found = [];
  for (const n of nodes) {
    let nearest = Infinity,
      along = 0;
    for (let i = 1; i < road.points.length; i++) {
      if (road.distances[i] < start || road.distances[i - 1] > end) continue;
      const a = road.points[i - 1],
        v = vector(a, road.points[i]),
        w = vector(a, n);
      const f = Math.max(
        0,
        Math.min(1, (w[0] * v[0] + w[1] * v[1]) / (v[0] ** 2 + v[1] ** 2 || 1)),
      );
      const error = Math.hypot(w[0] - f * v[0], w[1] - f * v[1]);
      if (error < nearest) {
        nearest = error;
        along =
          road.distances[i - 1] +
          f * (road.distances[i] - road.distances[i - 1]);
      }
    }
    if (
      nearest <= 12 &&
      along >= Math.max(start, 6) &&
      along < Math.min(end, road.length - 2)
    )
      found.push({
        ...n,
        at: along,
        locationSource: n.locationSource || "mapped",
      });
  }
  return found
    .sort((a, b) => a.at - b.at)
    .filter((s, i, list) => !i || s.at - list[i - 1].at > 30);
}
// Each junction has an independent schedule on the simulation clock. Sampling
// a phase uses only the schedule and elapsed time, even while the car is parked.
class SignalClock {
  constructor(random = Math.random) {
    this.random = random;
    this.plans = new Map();
  }
  phase(signal, elapsed) {
    const key = signal.id ?? `${signal.lat},${signal.lng}`;
    let plan = this.plans.get(key);
    if (!plan) {
      const first = this.cycle(this.random, 0);
      const offset = this.random() * first.end;
      first.start -= offset;
      first.end -= offset;
      // After initialization this junction owns its random sequence. Polling a
      // different junction cannot consume any of its future phase durations.
      let seed = Math.floor(this.random() * 0x100000000);
      const random = () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 0x100000000;
      };
      plan = { cycles: [first], random };
      this.plans.set(key, plan);
    }
    let cycle = plan.cycles.at(-1);
    while (elapsed >= cycle.end) {
      cycle = this.cycle(plan.random, cycle.end);
      plan.cycles.push(cycle);
    }
    if (elapsed < cycle.start) cycle = plan.cycles.find(c => elapsed < c.end);
    const t = elapsed - cycle.start;
    if (t < cycle.red) return "red";
    if (t < cycle.red + cycle.green) return "green";
    return "amber";
  }
  cycle(random, start) {
    const red = 16 + Math.floor(random() * 25);
    const green = 18 + Math.floor(random() * 28);
    return { start, red, green, end: start + red + green + 3 };
  }
}
class Drive {
  constructor(road, clock = new SignalClock()) {
    this.clock = clock;
    this.road = road;
    this.distance = 0;
    this.speed = 0;
    this.seconds = 0;
    this.cleared = new Set();
  }
  step(dt, signals, observed = () => null) {
    this.seconds += dt;
    const d = this.distance,
      road = this.road;
    const signal = signals.find(
      (s) => s.at >= d - 0.1 && !this.cleared.has(s.at),
    );
    const reading = signal && observed(signal);
    const phase = signal && (reading || this.clock.phase(signal, this.seconds));
    const gap = signal ? signal.at - 3 - d : Infinity;
    let stop = road.length;
    if (signal && phase === "amber" && gap < (this.speed * this.speed) / 5 + 1)
      this.cleared.add(signal.at);
    if (signal && phase !== "green" && !this.cleared.has(signal.at))
      stop = Math.min(stop, Math.max(d, signal.at - 3));
    if (signal && phase === "green" && gap <= 0.5 && this.speed > 0.5)
      this.cleared.add(signal.at);
    let target = Math.min(11, Math.sqrt(4.4 * Math.max(0, stop - d)));
    for (const turn of road.turns) {
      const ahead = turn.at - d;
      if (ahead >= -3 && ahead < 40)
        target = Math.min(
          target,
          Math.sqrt(turn.speed ** 2 + 4.4 * Math.max(0, ahead)),
        );
    }
    const old = this.speed;
    this.speed = Math.max(old - 2.8 * dt, Math.min(target, old + 1.65 * dt));
    this.distance = Math.min(stop, d + ((old + this.speed) * dt) / 2);
    if (stop - this.distance < 0.08) {
      this.distance = stop;
      this.speed = 0;
    }
    const nearby = signal && signal.at - this.distance <= 140;
    return {
      ...road.at(this.distance),
      speedKmh: Math.round(this.speed * 3.6),
      signal: nearby
        ? {
            lat: signal.lat,
            lng: signal.lng,
            phase,
            locationSource: signal.locationSource,
            phaseSource: reading ? "observed" : "simulated",
            metres: Math.max(0, Math.round(signal.at - this.distance)),
          }
        : null,
      waiting: Boolean(nearby && stop < road.length && this.speed === 0),
      done: this.distance >= road.length,
    };
  }
}
module.exports = { track, projectSignals, SignalClock, Drive };
