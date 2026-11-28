// Baseline horn bouts per moving minute, and probability of an additional tap.
// These are demo parameters for one vehicle. See README for the observational evidence.
const areas = {
  mumbai: [18.935, 72.832, 9.0, 0.55],
  nairobi: [-1.286, 36.822, 5.6, 0.4],
  bogota: [4.711, -74.072, 4.2, 0.35],
  tokyo: [35.681, 139.766, 3.3, 0.34],
  london: [51.509, -0.126, 2.8, 0.24],
  sydney: [-33.873, 151.207, 2.2, 0.2],
  hamburg: [53.563, 9.92, 2.4, 0.22],
};
function localArea(name, point) {
  if (Object.hasOwn(areas, name)) return name;
  return (
    Object.keys(areas).find((key) => {
      const [lat, lng] = areas[key];
      return (
        Math.hypot(
          point.lat - lat,
          (point.lng - lng) * Math.cos((lat * Math.PI) / 180),
        ) *
          111 <
        35
      );
    }) || "default"
  );
}
class HornPattern {
  constructor(area, random = Math.random) {
    this.random = random;
    const [, , bouts, repeat] = areas[area] || [0, 0, 3.0, 0.28];
    this.rate = bouts * (0.72 + random() * 0.56);
    this.repeat = repeat;
    this.nextTap = 0;
    this.remaining = 0;
    this.wait = 0;
    this.departure = 0;
  }
  press(dt, movement) {
    const { waiting, signal, speedKmh } = movement;
    if (!waiting && this.wait >= 3) this.departure = 5;
    this.wait = waiting ? this.wait + dt : 0;
    this.departure = Math.max(0, this.departure - dt);
    this.nextTap = Math.max(0, this.nextTap - dt);
    if (this.nextTap > 0) return false;
    if (!this.remaining) {
      const traffic = this.departure
        ? 1.8
        : waiting
          ? this.wait < 3
            ? 0.3
            : 1.25
          : signal && signal.metres < 45
            ? 1.35
            : speedKmh > 30
              ? 0.78
              : 1;
      if (this.random() >= -Math.expm1((-dt * this.rate * traffic) / 60))
        return false;
      this.remaining =
        this.random() < this.repeat ? (this.random() < 0.38 ? 3 : 2) : 1;
    }
    this.remaining--;
    this.nextTap = this.remaining
      ? 0.35 + this.random() * 0.85
      : 1 + this.random() * 1.4;
    return true;
  }
}
module.exports = { HornPattern, localArea };
