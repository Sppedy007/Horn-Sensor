import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { cities, playCity } from "../api/demo";

const files = import.meta.glob("../../../routes/*.geojson", {
  query: "?raw",
  import: "default",
  eager: true,
});
function outline(coordinates) {
  const latitude =
    coordinates.reduce((sum, p) => sum + p[1], 0) / coordinates.length;
  const xy = coordinates.map(([x, y]) => [
    x * Math.cos((latitude * Math.PI) / 180),
    -y,
  ]);
  const x = xy.map((p) => p[0]),
    y = xy.map((p) => p[1]);
  const left = Math.min(...x),
    top = Math.min(...y),
    width = Math.max(...x) - left,
    height = Math.max(...y) - top;
  const scale = Math.min(180 / (width || 1), 92 / (height || 1));
  return xy.map(([a, b]) => [
    (a - left - width / 2) * scale + 110,
    (b - top - height / 2) * scale + 60,
  ]);
}
const routes = cities.map(([id, city, country]) => {
  const file = JSON.parse(files["../../../routes/" + id + ".geojson"]);
  const geometry = file.geometry.coordinates;
  return { id, city, country, points: outline(geometry) };
});

function Trace({ route }) {
  const first = route.points[0],
    last = route.points.at(-1);
  return (
    <svg className="atlas-trace" viewBox="0 0 220 120" aria-hidden="true">
      <polyline
        points={route.points.map((point) => point.join(",")).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle
        cx={first[0]}
        cy={first[1]}
        r="3.8"
        fill="var(--surface)"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx={last[0]} cy={last[1]} r="3.8" fill="currentColor" />
    </svg>
  );
}
export default function RouteAtlas() {
  const navigate = useNavigate();
  const [opening, setOpening] = useState(null);
  const [error, setError] = useState("");
  async function launch(id) {
    const login = "/?view=login&city=" + id;
    if (!sessionStorage.getItem("horntrack_token")) return navigate(login);
    setOpening(id);
    setError("");
    try {
      navigate(await playCity(id));
    } catch (err) {
      if (err.response?.status === 401) navigate(login);
      else
        setError("Could not start this drive. Choose the city to try again.");
    } finally {
      setOpening(null);
    }
  }
  return (
    <section className="atlas" id="routes" aria-labelledby="atlas-title">
      <div className="atlas-heading">
        <h2 id="atlas-title">Explore the demo routes</h2>
        <span>{cities.length} cities</span>
      </div>
      <div className="atlas-grid">
        {routes.map((route) => (
          <button
            key={route.id}
            className="atlas-card"
            disabled={Boolean(opening)}
            onClick={() => launch(route.id)}
            aria-label={"Drive in " + route.city}
          >
            <Trace route={route} />
            <span className="atlas-caption">
              <span>
                <strong>{route.city}</strong>
                <small>
                  {opening === route.id ? "Starting drive…" : route.country}
                </small>
              </span>
              <span aria-hidden="true">↗︎</span>
            </span>
          </button>
        ))}
      </div>
      <p className="attribution">
        Route data © OpenStreetMap contributors. Hamburg lane data from the City
        of Hamburg.
      </p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
