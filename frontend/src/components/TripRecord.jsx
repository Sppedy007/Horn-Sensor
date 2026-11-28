import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";
import {
  buildTrafficSegments,
  getTrafficColor,
} from "../utils/trafficSegments";
import LiveVehicle from "./LiveVehicle";
import { localTime } from "../utils/time";
import { unwrapTrack, nearestLongitude } from "../utils/longitude";
const isRepeat = (event) => event.window_count >= 3;
function Frame({ points, revision, live }) {
  const map = useMap();
  const fitted = useRef(-1);
  useEffect(() => {
    if ((live && !revision) || fitted.current === revision || !points.length)
      return;
    fitted.current = revision;
    map.fitBounds(
      points.map((p) => [p.lat, p.lng]),
      { padding: [30, 30], maxZoom: 16, animate: false },
    );
  }, [points, map, revision, live]);
  return null;
}
const trafficLabels = {
  none: "Clear estimate",
  medium: "Moderate estimate",
  high: "Heavy estimate",
  unknown: "Unknown",
};
export default function TripRecord({ trip, source }) {
  const [revision, setRevision] = useState(0);
  const live = Array.isArray(trip.recentEvents);
  const [following, setFollowing] = useState(true);
  const pauseFollow = useCallback(() => setFollowing(false), []);
  const path = useMemo(() => unwrapTrack(trip.path), [trip.path]);
  const recorded = trip.recentEvents || trip.hornEvents;
  const anchor = path.at(-1)?.lng;
  const events = useMemo(
    () =>
      anchor == null
        ? unwrapTrack(recorded || [])
        : (recorded || []).map((event) => ({
            ...event,
            lng: nearestLongitude(event.lng, anchor),
          })),
    [anchor, recorded],
  );
  const points = path.length ? path : events;
  const simulation = live && path.at(-1)?.simulation;
  const signal = simulation?.signal;
  const phaseColors = { red: "#ff6865", amber: "#ffc45c", green: "#51ddaa" };
  const initial = live && path.length ? path.at(-1) : points[0];
  return (
    <>
      <div className="metrics">
        <div>
          <strong>{trip.total_horns}</strong>
          <span>Horn presses</span>
        </div>
        <div>
          <strong>{trip.repeated_horns}</strong>
          <span>Repeat flags</span>
        </div>
        <div>
          <strong>
            {localTime(trip.start_time, { hour: "2-digit", minute: "2-digit" })}
          </strong>
          <span>Trip started</span>
        </div>
      </div>
      <div className="record">
        <section>
          <div className="section-head">
            <h2>Route</h2>
            <div className="map-tools">
              {source && <small>{source}</small>}
              {live && path.length > 0 && (
                <button
                  aria-pressed={following}
                  onClick={() => setFollowing((value) => !value)}
                >
                  {following ? "Following vehicle" : "Follow vehicle"}
                </button>
              )}
              {points.length > 0 && (
                <button
                  onClick={() => {
                    setFollowing(false);
                    setRevision((n) => n + 1);
                  }}
                >
                  Fit route
                </button>
              )}
            </div>
          </div>
          {points.length ? (
            <div className="map">
              <MapContainer
                key={trip.id}
                center={[initial.lat, initial.lng]}
                zoom={live ? 18 : 15}
                scrollWheelZoom={false}
              >
                <Frame points={points} revision={revision} live={live} />
                {live && path.length > 0 && (
                  <LiveVehicle
                    path={path}
                    following={following}
                    pauseFollow={pauseFollow}
                  />
                )}
                {signal && (
                  <CircleMarker
                    center={[signal.lat, nearestLongitude(signal.lng, anchor)]}
                    radius={9}
                    pathOptions={{
                      color: "#111c2b",
                      weight: 3,
                      fillColor: phaseColors[signal.phase],
                      fillOpacity: 1,
                    }}
                  >
                    <Popup>
                      {signal.phase} light · {signal.locationSource} position ·{" "}
                      {signal.phaseSource} phase
                    </Popup>
                  </CircleMarker>
                )}
                <TileLayer
                  url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                />
                {buildTrafficSegments(path).map((seg, i) => (
                  <Polyline
                    key={i}
                    positions={seg.positions}
                    color={getTrafficColor(seg.traffic)}
                    smoothFactor={0}
                    weight={5}
                  />
                ))}
                {!live && path.length > 0 && (
                  <CircleMarker
                    center={[path.at(-1).lat, path.at(-1).lng]}
                    radius={5}
                    pathOptions={{ color: "#65e5f5", fillOpacity: 1 }}
                  >
                    <Popup>Last recorded position</Popup>
                  </CircleMarker>
                )}
                {events.map((e) => (
                  <CircleMarker
                    key={e.id}
                    center={[e.lat, e.lng]}
                    radius={6}
                    pathOptions={{
                      color: "#12263b",
                      weight: 2,
                      fillColor: isRepeat(e) ? "#ffc46f" : "#65e5f5",
                      fillOpacity: 1,
                    }}
                  >
                    <Popup>
                      {isRepeat(e) ? "Repeat flag" : "Horn press"} ·{" "}
                      {localTime(e.timestamp)}
                    </Popup>
                  </CircleMarker>
                ))}
              </MapContainer>
            </div>
          ) : (
            <p className="empty">Waiting for the first position.</p>
          )}
          {simulation && (
            <div className="drive-status">
              <strong>{simulation.speedKmh} km/h</strong>
              {signal && (
                <>
                  <span
                    className="phase-dot"
                    style={{ background: phaseColors[signal.phase] }}
                  />
                  <span>
                    {simulation.waiting
                      ? "Waiting at " + signal.phase
                      : signal.phase[0].toUpperCase() +
                        signal.phase.slice(1) +
                        " light · " +
                        signal.metres +
                        " m"}
                  </span>
                  <small>
                    {signal.locationSource === "mapped"
                      ? "Mapped light"
                      : "Generated light"}{" "}
                    ·{" "}
                    {signal.phaseSource === "observed"
                      ? "Observed phase"
                      : "Simulated phase"}
                  </small>
                </>
              )}
            </div>
          )}
          <div className="legend">
            {Object.entries(trafficLabels).map(([k, v]) => (
              <span key={k}>
                <i style={{ background: getTrafficColor(k) }} />
                {v}
              </span>
            ))}
          </div>
        </section>
        <section>
          <div className="section-head">
            <h2>Event log</h2>
            <small>{trip.recentEvents ? "Latest 10" : "All presses"}</small>
          </div>
          {events.length ? (
            <ol className="events">
              {events.map((e) => (
                <li key={e.id} data-repeat={isRepeat(e)}>
                  <time>
                    {localTime(e.timestamp, {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: false,
                    })}
                  </time>
                  <div>
                    <b>{isRepeat(e) ? "Repeat flag" : "Horn press"}</b>
                    <small>
                      {e.window_count == null
                        ? "Legacy recording"
                        : e.window_count +
                          " in " +
                          e.window_seconds +
                          "s · " +
                          (trafficLabels[e.traffic_level] || "Unknown")}
                    </small>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="empty">No horn presses recorded.</p>
          )}
        </section>
      </div>
    </>
  );
}
