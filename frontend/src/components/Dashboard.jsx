import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import { cityLabel } from "../api/demo";
import api, { API_BASE_URL, sessionToken } from "../api/client";
import TripRecord from "./TripRecord";
export default function Dashboard() {
  const { arduinoId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true,
      version = 0;
    let current = null;
    let pending = false;
    let buffered = [];
    const render = (next) => {
      current = next;
      if (active) setData(next);
    };
    async function sync() {
      const n = ++version;
      pending = true;
      buffered = [];
      try {
        const { data: snapshot } = await api.get(
          "/api/users/" + encodeURIComponent(arduinoId) + "/dashboard",
        );
        if (active && n === version) {
          render(snapshot);
          setError("");
          pending = false;
          const events = buffered;
          buffered = [];
          for (const [payload, kind] of events) update(payload, kind);
        }
      } catch {
        if (active && n === version) {
          pending = false;
          setError("Could not load this trip.");
        }
      }
    }
    const socket = io(API_BASE_URL, {
      auth: { token: sessionToken() },
    });
    socket.on("connect", () => {
      setConnected(true);
      sync();
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", () => setConnected(false));
    function update(payload, kind) {
      if (pending) {
        buffered.push([payload, kind]);
        return;
      }
      if (!current?.activeTrip || current.activeTrip.id !== payload.tripId) {
        sync();
        return;
      }
      const trip = { ...current.activeTrip };
      if (kind === "location") {
        if (trip.path.some((p) => p.id === payload.id)) return;
        trip.path = [...trip.path, payload].sort(
          (a, b) => a.timestamp.localeCompare(b.timestamp) || a.id - b.id,
        );
      } else {
        if (
          trip.recentEvents.some((e) => e.id === payload.event.id) ||
          payload.total_horns < trip.total_horns
        )
          return;
        trip.recentEvents = [
          payload.event,
          ...trip.recentEvents.filter((e) => e.id !== payload.event.id),
        ].slice(0, 10);
        trip.total_horns = payload.total_horns;
        trip.repeated_horns = payload.repeated_horns;
      }
      render({ ...current, activeTrip: trip });
    }
    socket.on("location:update", (p) => update(p, "location"));
    socket.on("horn:new", (p) => update(p, "horn"));
    socket.on("trip:ended", sync);
    sync();
    return () => {
      active = false;
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [arduinoId, attempt]);
  async function replay() {
    try {
      await api.post("/api/demo/replay");
      setAttempt(n => n + 1);
    } catch { setError("Could not restart the demo."); }
  }
  async function end() {
    try {
      await api.post("/api/trips/end", { arduinoId });
      setAttempt((n) => n + 1);
    } catch {
      setError("Could not end the trip.");
    }
  }
  return (
    <>
      <div className="toolbar">
        <span className="status" data-connected={connected}>
          {connected ? "● Connected" : "○ Offline"}
        </span>
        <nav>
          <Link to={"/history/" + encodeURIComponent(arduinoId)}>
            History ↗
          </Link>
          <button
            onClick={() => {
              sessionStorage.removeItem("horntrack_token");
              sessionStorage.removeItem("horntrack_demo_id");
              sessionStorage.removeItem("horntrack_demo_token");
              navigate("/");
            }}
          >
            Sign out
          </button>
        </nav>
      </div>
      <div className="title-row">
        <div>
          <small>
            {data?.user.numberPlate} · {arduinoId}
          </small>
          <h1>{data?.demo && cityLabel(data.demo.city) ? cityLabel(data.demo.city)+" demo drive" : "Trip monitor"}</h1>
          {data?.demo?.metres > 0 && <p>{(data.demo.metres/1000).toFixed(2)} km · Simulated drive</p>}
        </div>
        {data?.activeTrip && <button onClick={end}>End trip</button>}
      </div>
      {error && (
        <p role="alert">
          {error}{" "}
          <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </p>
      )}
      {data?.activeTrip ? (
        <TripRecord trip={data.activeTrip} source={data.trafficSource} />
      ) : (
        <div className="waiting">
          {data?.demo ? <>
            <h2>{data.demo.state === "failed" ? "Drive interrupted" : data.demo.state === "finished" ? "Drive complete" : "Starting your drive…"}</h2>
            {["finished","failed"].includes(data.demo.state) && <button className="primary" onClick={replay}>Start another drive</button>}
          </> : <>
            <h2>{data ? "Waiting for your sensor" : "Loading trip…"}</h2>
            {data && <p>The next location or horn press starts a trip.</p>}
          </>}
        </div>
      )}
    </>
  );
}
