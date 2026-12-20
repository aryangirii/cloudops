import { useMemo } from "react";
import { Link } from "react-router-dom";
import SimulationChart from "../components/SimulationChart";
import { EmptyState, ErrorState } from "../components/FeedbackState";
import { useSimulation } from "../hooks/useSimulation";

const SCENARIOS = [
  ["cpu-overload", "CPU overload"],
  ["high-memory-utilization", "High memory utilization"],
  ["api-gateway-failure", "API gateway failure"],
  ["database-connection-failure", "Database connection failure"],
  ["normal-operation", "Normal system operation"],
];

function formatTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

export default function SimulatorPage() {
  const {
    error,
    events,
    pause,
    playbackIndex,
    reset,
    result,
    resume,
    scenario,
    setScenario,
    start,
    state,
    telemetry,
  } = useSimulation();

  const currentReading = telemetry.at(-1);
  const alertEvent = [...events].reverse().find(
    (event) => event.type === "alert_detected" || event.type === "alert_escalated",
  );
  const recovered = events.some((event) => event.type === "recovery_detected");
  const systemStatus = recovered ? "Recovered (simulated)" : alertEvent ? "Alert active" : "Normal";
  const severityClass = alertEvent?.severity
    ? `severity-${alertEvent.severity.toLowerCase()}`
    : "";
  const scenarioLabel = useMemo(
    () => SCENARIOS.find(([value]) => value === scenario)?.[1] || "Select a scenario",
    [scenario],
  );
  const canChooseScenario = ["idle", "completed", "error"].includes(state);

  return (
    <div className="dashboard-page simulator-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Learning workspace</p>
          <h1>Incident simulator</h1>
          <p className="page-description">
            Explore backend-generated scenarios. All readings and incidents here are simulated;
            no cloud infrastructure is monitored or changed.
          </p>
        </div>
      </div>

      <section aria-label="Simulation controls" className="content-panel simulation-controls">
        <div className="simulation-scenario">
          <label htmlFor="simulation-scenario">Scenario</label>
          <select
            disabled={!canChooseScenario}
            id="simulation-scenario"
            onChange={(event) => setScenario(event.target.value)}
            value={scenario}
          >
            {SCENARIOS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="simulation-actions">
          {state === "playing" ? (
            <button className="button button-secondary" onClick={pause} type="button">Pause</button>
          ) : state === "paused" ? (
            <button className="button button-primary" onClick={resume} type="button">Resume</button>
          ) : (
            <button className="button button-primary" disabled={state === "loading"} onClick={start} type="button">
              {state === "loading" ? "Preparing simulation…" : state === "completed" ? "Run again" : "Start simulation"}
            </button>
          )}
          <button
            className="button button-secondary"
            disabled={state === "idle"}
            onClick={reset}
            type="button"
          >
            Reset
          </button>
        </div>
      </section>

      {error && <ErrorState message={error} />}

      {state === "idle" && !result ? (
        <EmptyState
          title="Choose a scenario to begin"
          description="CloudOps will generate a short sequence of simulated telemetry and response events."
        />
      ) : state === "loading" ? (
        <section aria-live="polite" className="content-panel simulator-loading">
          <span className="loading-indicator" aria-hidden="true" />
          <p>Requesting simulated telemetry from the CloudOps API…</p>
        </section>
      ) : state === "error" ? (
        <EmptyState
          action={<button className="button button-primary" onClick={start} type="button">Try again</button>}
          title="Simulation could not start"
          description="Check the request and your connection, then try again."
        />
      ) : result ? (
        <>
          <div className="simulation-banner">
            <span className="simulation-indicator" />
            <span>Simulated data</span>
            <span className="simulation-banner-divider" />
            <span>{scenarioLabel}</span>
            {state === "paused" && <strong>Playback paused</strong>}
            {state === "completed" && <strong>Simulation complete</strong>}
            {state === "playing" && <strong>Reading {playbackIndex} of {result.telemetry.length}</strong>}
          </div>

          <section aria-label="Current simulated system status" className="simulation-metrics">
            <article className="simulation-metric-card">
              <span className="simulation-metric-label">Current metric</span>
              <strong>{currentReading ? `${currentReading.value} ${currentReading.unit}` : "Waiting…"}</strong>
              <span>{currentReading?.label || "Awaiting first reading"}</span>
            </article>
            <article className="simulation-metric-card">
              <span className="simulation-metric-label">Configured threshold</span>
              <strong>
                {currentReading
                  ? `${currentReading.threshold} ${currentReading.unit}`
                  : result.telemetry[0] && `${result.telemetry[0].threshold} ${result.telemetry[0].unit}`}
              </strong>
              <span>Demo rule from the simulation response</span>
            </article>
            <article className="simulation-metric-card">
              <span className="simulation-metric-label">Detected severity</span>
              <strong className={severityClass}>{alertEvent?.severity || "No alert"}</strong>
              <span>Based on returned threshold events</span>
            </article>
            <article className="simulation-metric-card">
              <span className="simulation-metric-label">System status</span>
              <strong className={recovered ? "simulation-recovered" : alertEvent ? "simulation-alert" : ""}>
                {playbackIndex === 0 ? "Starting" : systemStatus}
              </strong>
              <span>Simulated state only</span>
            </article>
          </section>

          <section aria-labelledby="telemetry-title" className="content-panel simulation-panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Simulated telemetry</p>
                <h2 id="telemetry-title">{currentReading?.label || result.telemetry[0]?.label || "Metric readings"}</h2>
              </div>
              <span className="simulation-reading-count">
                {telemetry.length} / {result.telemetry.length} readings
              </span>
            </div>
            <SimulationChart
              metricLabel={currentReading?.label || result.telemetry[0]?.label || "Metric"}
              readings={telemetry}
              threshold={result.telemetry[0]?.threshold ?? 0}
              unit={result.telemetry[0]?.unit || ""}
            />
            {currentReading && (
              <p aria-live="polite" className="current-reading">
                Reading {currentReading.sequence}: {currentReading.value} {currentReading.unit} at {formatTime(currentReading.timestamp)}
                {currentReading.breached && <strong> · Threshold exceeded</strong>}
              </p>
            )}
          </section>

          <section aria-labelledby="event-log-title" className="content-panel event-log-panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Simulation activity</p>
                <h2 id="event-log-title">Event timeline</h2>
              </div>
              <span className="simulation-reading-count">{events.length} events</span>
            </div>
            {events.length ? (
              <ol className="simulation-event-list">
                {events.map((event) => (
                  <li className={`simulation-event event-${event.type}`} key={event.id}>
                    <span aria-hidden="true" className="simulation-event-marker" />
                    <time dateTime={event.timestamp}>{formatTime(event.timestamp)}</time>
                    <div className="simulation-event-content">
                      <strong>{event.type.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase())}</strong>
                      <p>{event.message}</p>
                      {event.severity && (
                        <span className={`severity-text severity-${event.severity.toLowerCase()}`}>
                          {event.severity} severity
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="simulation-empty-events">Events will appear as the readings are played.</p>
            )}
          </section>

          {result.incident && (
            <section aria-label="Generated incident" className="generated-incident">
              <div>
                <p className="eyebrow">Simulated incident created</p>
                <h2>{result.incident.title}</h2>
                <p>This incident belongs to your account and is labeled as simulated.</p>
              </div>
              <Link className="button button-secondary" to={`/incidents/${result.incident.id}`}>
                View incident
              </Link>
            </section>
          )}

          {state === "completed" && (
            <section aria-labelledby="simulation-summary-title" className="simulation-summary">
              <div>
                <p className="eyebrow">Run summary</p>
                <h2 id="simulation-summary-title">Simulation complete</h2>
                <p>
                  {result.summary.sampleCount} readings · {result.summary.eventCount} events ·{" "}
                  {result.summary.alertTriggered ? `${result.summary.severity} alert` : "No alert"}
                  {result.summary.recoveryDetected ? " · Simulated recovery detected" : ""}
                </p>
                <small>Recovery describes only simulated readings; it does not mean a real service was repaired.</small>
              </div>
              <button className="button button-secondary" onClick={reset} type="button">Reset simulation</button>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
