import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import IncidentForm from "../components/IncidentForm";
import { ErrorState, LoadingState } from "../components/FeedbackState";
import { createIncident, getIncident, updateIncident } from "../services/incidentService";

const EMPTY_INCIDENT = {
  title: "",
  description: "",
  service: "",
  severity: "Medium",
  status: "Open",
};

export default function IncidentEditorPage() {
  const { incidentId } = useParams();
  const navigate = useNavigate();
  const isEditing = Boolean(incidentId);
  const [incident, setIncident] = useState(isEditing ? null : EMPTY_INCIDENT);
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadIncident = useCallback(async () => {
    if (!isEditing) {
      return;
    }
    setLoading(true);
    setError("");
    try {
      setIncident(await getIncident(incidentId));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [incidentId, isEditing]);

  useEffect(() => {
    if (isEditing) {
      loadIncident();
    }
  }, [isEditing, loadIncident]);

  async function handleSubmit(fields) {
    setSaving(true);
    setError("");
    try {
      if (isEditing) {
        await updateIncident(incidentId, fields);
      } else {
        await createIncident(fields);
      }
      navigate("/incidents", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading incident…" />;
  }
  if (error && isEditing && !incident) {
    return <ErrorState message={error} onRetry={loadIncident} />;
  }

  return (
    <section className="content-panel editor-panel">
      <Link className="back-link" to="/incidents">← All incidents</Link>
      <p className="eyebrow">{isEditing ? "Update record" : "New record"}</p>
      <h1>{isEditing ? "Edit incident" : "Create incident"}</h1>
      <p className="page-description">Provide clear details to help coordinate response.</p>
      <IncidentForm
        error={error}
        initialValues={incident || EMPTY_INCIDENT}
        loading={saving}
        onCancel={() => navigate(isEditing ? `/incidents/${incidentId}` : "/incidents")}
        onSubmit={handleSubmit}
        submitLabel={isEditing ? "Save changes" : "Create incident"}
      />
    </section>
  );
}
