import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../api/client";

import { cityLabel, playCity } from "../api/demo";

export default function Register({ pair }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const city = params.get("city");
  const label = cityLabel(city);
  const [localDemo, setLocalDemo] = useState(null);
  useEffect(() => {
    let active = true;
    if (label)
      api
        .get("/api/demo/options")
        .then(({ data }) => {
          if (active) setLocalDemo(data.localSignIn);
        })
        .catch(() => {
          if (active) setLocalDemo(false);
        });
    return () => {
      active = false;
    };
  }, [label]);
  async function localSignIn() {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/api/demo/sign-in", { city });
      sessionStorage.setItem("horntrack_token", data.token);
      sessionStorage.removeItem("horntrack_demo_token");
      sessionStorage.removeItem("horntrack_demo_id");
      navigate("/dashboard/" + encodeURIComponent(data.arduinoId));
    } catch {
      setError("Could not start the demo. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post(
        "/api/users/" + (pair ? "register" : "login"),
        label ? { ...fields, demoCity: city } : fields,
      );
      sessionStorage.setItem("horntrack_token", data.token);
      sessionStorage.removeItem("horntrack_demo_id");
      sessionStorage.removeItem("horntrack_demo_token");
      navigate(
        label
          ? await playCity(city)
          : "/dashboard/" + encodeURIComponent(data.arduinoId),
      );
    } catch (err) {
      setError(
        err.response?.data?.error || "Unable to reach the server. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const fields = [
    ["arduinoId", "Sensor ID", "text", "ARD-9988X"],
    ...(pair
      ? [
          [
            "pairingCode",
            "One-time pairing code",
            "password",
            "From sensor setup",
          ],
          ["numberPlate", "Number plate", "text", "Vehicle registration"],
          ["phoneNumber", "Phone number", "tel", "Include country code"],
        ]
      : []),
    [
      "password",
      pair ? "Create password" : "Password",
      "password",
      pair ? "At least 10 characters" : "Enter password",
    ],
  ];
  return (
    <div className="onboard">
      <section>
        <h1>
          {pair
            ? "Pair your sensor"
            : label
              ? "Drive in " + label
              : "Open your log"}
        </h1>
        {label && <p>Sign in to start a randomized drive in {label}.</p>}
        {label && localDemo && !pair && (
          <button className="primary" disabled={busy} onClick={localSignIn}>
            Sign in as demo driver →
          </button>
        )}
        {(!label || localDemo === false || pair) && (
          <form key={String(pair)} onSubmit={submit}>
            {fields.map(([name, title, type, hint]) => (
              <label key={name}>
                {title}
                <input
                  required
                  name={name}
                  type={type}
                  placeholder={hint}
                  minLength={name === "password" ? 10 : undefined}
                  autoComplete={
                    name === "password"
                      ? pair
                        ? "new-password"
                        : "current-password"
                      : name === "arduinoId"
                        ? "username"
                        : name === "phoneNumber"
                          ? "tel"
                          : "off"
                  }
                />
              </label>
            ))}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? "Connecting…" : pair ? "Pair sensor" : "Sign in"}{" "}
              <span>→</span>
            </button>
          </form>
        )}
        {localDemo && label && !pair && error && <p role="alert">{error}</p>}
        {(!label || localDemo === false || pair) && (
          <p className="alternate">
            {pair ? "Already paired? " : "New sensor? "}
            <Link
              to={
                (pair ? "/?view=login" : "/?view=pair") +
                (label ? "&city=" + city : "")
              }
            >
              {pair ? "Sign in" : "Pair your sensor"}
            </Link>
          </p>
        )}
      </section>
      <aside className="account-photo" aria-hidden="true" />
    </div>
  );
}
