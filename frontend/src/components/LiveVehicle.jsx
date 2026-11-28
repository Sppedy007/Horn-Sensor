import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";

const vehicleIcon = L.divIcon({
  className: "vehicle-marker",
  html: '<span class="vehicle-arrow"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 28 28l-12-6-12 6z" fill="#59dcf0" stroke="#10233b" stroke-width="2.5" stroke-linejoin="round"/></svg></span>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});
const fixTime = (p) =>
  Date.parse(
    p.timestamp.includes("T")
      ? p.timestamp
      : p.timestamp.replace(" ", "T") + "Z",
  );

function center(map, position) {
  const offset = map
    .latLngToContainerPoint(position)
    .subtract(map.getSize().divideBy(2))
    .round();
  if (offset.x || offset.y) map.panBy(offset, { animate: false });
}

export default function LiveVehicle({ path, following, pauseFollow }) {
  const map = useMap();
  const state = useRef(null);
  useEffect(() => {
    const s = {
      marker: null,
      frame: 0,
      following: false,
      lastId: null,
      queue: [],
      started: 0,
    };
    state.current = s;
    map.on("dragstart", pauseFollow);
    return () => {
      map.off("dragstart", pauseFollow);
      cancelAnimationFrame(s.frame);
      s.marker?.remove();
      state.current = null;
    };
  }, [map, pauseFollow]);
  useEffect(() => {
    const s = state.current;
    s.following = following;
    if (following && s.marker) center(map, s.marker.getLatLng());
  }, [map, following]);
  useEffect(() => {
    const s = state.current;
    const last = path.at(-1);
    if (!last || last.id === s.lastId) return;
    const position = L.latLng(last.lat, last.lng);
    const prev = path.findLastIndex((p) => p.id === s.lastId);
    s.lastId = last.id;
    if (!s.marker)
      s.marker = L.marker(position, {
        icon: vehicleIcon,
        title: "Vehicle position",
        alt: "Vehicle position",
        zIndexOffset: 1000,
      }).addTo(map);
    const reset = () => {
      cancelAnimationFrame(s.frame);
      s.frame = 0;
      s.started = 0;
      s.queue = [];
      s.marker.setLatLng(position);
      if (s.following) center(map, position);
    };
    if (
      prev < 0 ||
      path.length - prev > 6 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      reset();
      return;
    }
    for (let i = prev + 1; i < path.length; i++) {
      const from = L.latLng(path[i - 1].lat, path[i - 1].lng);
      const to = L.latLng(path[i].lat, path[i].lng);
      const interval = fixTime(path[i]) - fixTime(path[i - 1]);
      if (
        !Number.isFinite(interval) ||
        interval > 8000 ||
        from.distanceTo(to) > 250 ||
        s.queue.length > 4
      ) {
        reset();
        return;
      }
      s.queue.push({
        from,
        to,
        duration: Math.max(50, Math.min(2500, interval)),
      });
    }
    function draw(now) {
      const leg = s.queue[0];
      if (!s.started) s.started = now;
      const t = Math.min(1, (now - s.started) / leg.duration);
      const pos = L.latLng(
        leg.from.lat + (leg.to.lat - leg.from.lat) * t,
        leg.from.lng + (leg.to.lng - leg.from.lng) * t,
      );
      s.marker.setLatLng(pos);
      if (!leg.from.equals(leg.to)) {
        const dx =
          (leg.to.lng - leg.from.lng) * Math.cos((pos.lat * Math.PI) / 180);
        const angle =
          (Math.atan2(dx, leg.to.lat - leg.from.lat) * 180) / Math.PI;
        s.marker.getElement().firstElementChild.style.transform =
          "rotate(" + angle + "deg)";
      }
      if (s.following) center(map, pos);
      if (t === 1) {
        s.queue.shift();
        s.started = now;
      }
      if (s.queue.length) s.frame = requestAnimationFrame(draw);
      else {
        s.frame = 0;
        s.started = 0;
      }
    }
    if (s.queue.length && !s.frame) s.frame = requestAnimationFrame(draw);
  }, [path, map]);
  return null;
}
