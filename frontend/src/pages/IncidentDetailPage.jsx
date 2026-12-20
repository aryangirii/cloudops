import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ErrorState, LoadingState } from "../components/FeedbackState";
import { deleteIncident, getIncident } from "../services/incidentService";

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function IncidentDetailPage() {
  const { incidentId } = useParams();
  const navigate = useNavigate();
  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const loadIncident = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setIncident(await getIncident(incidentId));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [incidentId]);

  useEffect(() => {
    loadIncident();
  }, [loadIncident]);

  async function handleDelete() {
    if (!window.confirm(`Delete "${incident.title}"? This cannot be undone.`)) {
      return;
    }
    setDeleting(true);
    setError("");
    try {
      await deleteIncident(incident.id);
      navigate("/incidents", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
      setDeleting(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading incident…" />;
  }
  if (error && !incident) {
    return <ErrorState message={error} onRetry={loadIncident} />;
  }
  if (!incident) {
    return null;
  }

  return (
    <section className="content-panel detail-panel">
      <div className="detail-topline">
        <Link className="back-link" to="/incidents">← All incidents</Link>
        <div className="row-actions">
          <Link className="button button-secondary" to={`/incidents/${incident.id}/edit`}>Edit</Link>
          <button className="button button-danger" disabled={deleting} onClick={handleDelete} type="button">
            {deleting ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
      {error && <ErrorState message={error} />}
      <p className="eyebrow">{incident.service}</p>
      <h1>{incident.title}</h1>
      <div className="detail-meta">
        <span className={`severity-text severity-${incident.severity.toLowerCase()}`}>
          {incident.severity}
        </span>
        <span>{incident.status}</span>
        <span>{incident.source === "simulated" ? "Simulated incident" : "Manual incident"}</span>
        <span>Updated {formatDate(incident.updatedAt)}</span>
      </div>
      <h2>Description</h2>
      <p className="detail-description">{incident.description}</p>
    </section>
  );
}
