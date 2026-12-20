import { useEffect, useState } from "react";

const EMPTY_INCIDENT = {
  title: "",
  description: "",
  service: "",
  severity: "Medium",
  status: "Open",
};

const SEVERITIES = ["Critical", "High", "Medium", "Low"];
const STATUSES = ["Open", "In Progress", "Resolved"];

export default function IncidentForm({
  initialValues = EMPTY_INCIDENT,
  error,
  loading,
  onCancel,
  onSubmit,
  submitLabel,
}) {
  const [values, setValues] = useState(initialValues);
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    setValues(initialValues);
  }, [initialValues]);

  function updateField(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setValidationError("");
    if (!values.title.trim() || !values.description.trim() || !values.service.trim()) {
      setValidationError("Complete the title, description and service fields.");
      return;
    }

    await onSubmit({
      title: values.title.trim(),
      description: values.description.trim(),
      service: values.service.trim(),
      severity: values.severity,
      status: values.status,
    });
  }

  return (
    <form className="incident-form" onSubmit={handleSubmit}>
      {(error || validationError) && (
        <p className="form-error" role="alert">{validationError || error}</p>
      )}
      <label>
        Title
        <input
          maxLength={160}
          name="title"
          onChange={updateField}
          required
          value={values.title}
        />
      </label>
      <label>
        Description
        <textarea
          maxLength={10000}
          name="description"
          onChange={updateField}
          required
          rows={6}
          value={values.description}
        />
      </label>
      <label>
        Service
        <input
          maxLength={100}
          name="service"
          onChange={updateField}
          required
          value={values.service}
        />
      </label>
      <div className="form-grid">
        <label>
          Severity
          <select name="severity" onChange={updateField} value={values.severity}>
            {SEVERITIES.map((severity) => <option key={severity} value={severity}>{severity}</option>)}
          </select>
        </label>
        <label>
          Status
          <select name="status" onChange={updateField} value={values.status}>
            {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
      </div>
      <div className="form-actions">
        <button className="button button-primary" disabled={loading} type="submit">
          {loading ? "Saving…" : submitLabel}
        </button>
        <button className="button button-secondary" disabled={loading} onClick={onCancel} type="button">
          Cancel
        </button>
      </div>
    </form>
  );
}
