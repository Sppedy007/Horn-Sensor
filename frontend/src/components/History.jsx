import { localTime } from "../utils/time";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../api/client";
import TripRecord from "./TripRecord";
export default function History() {
  const { arduinoId } = useParams();
  const [trips, setTrips] = useState(null),
    [id, setId] = useState(null),
    [detail, setDetail] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      .get("/api/users/" + encodeURIComponent(arduinoId) + "/history")
      .then(({ data }) => {
        if (active) {
          setTrips(data);
          setId(data[0]?.id);
        }
      })
      .catch(() => {
        if (active) setError("Could not load trip history.");
      });
    return () => {
      active = false;
    };
  }, [arduinoId]);
  useEffect(() => {
    if (!id) return;
    let active = true;
    api
      .get("/api/trips/" + id)
      .then(({ data }) => {
        if (active) setDetail(data);
      })
      .catch(() => {
        if (active) setError("Could not open the selected trip.");
      });
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <>
      <div className="toolbar">
        <Link to={"/dashboard/" + encodeURIComponent(arduinoId)}>
          ← Trip monitor
        </Link>
        <small>{arduinoId}</small>
      </div>
      <h1>Journey archive</h1>
      {error && (
        <p role="alert">
          {error}{" "}
          <button onClick={() => window.location.reload()}>Retry</button>
        </p>
      )}
      {trips?.length ? (
        <>
          <label className="archive-select">
            Recorded journey
            <select
              value={id || ""}
              onChange={(e) => {
                setId(Number(e.target.value));
                setError("");
              }}
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {localTime(t.start_time)} · Trip {t.id} · {t.total_horns}{" "}
                  presses
                </option>
              ))}
            </select>
          </label>
          {detail?.id === id ? (
            <TripRecord trip={detail} />
          ) : (
            <p>Loading route…</p>
          )}
        </>
      ) : (
        <p className="empty">
          {trips ? "Completed trips will appear here." : "Loading journeys…"}
        </p>
      )}
    </>
  );
}
