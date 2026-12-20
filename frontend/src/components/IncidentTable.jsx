import { Link } from "react-router-dom";

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function IncidentTable({ incidents, onDelete, deletingId }) {
  return (
    <div className="table-scroll">
      <table className="incident-table">
        <thead>
          <tr>
            <th scope="col">Incident</th>
            <th scope="col">Service</th>
            <th scope="col">Severity</th>
            <th scope="col">Status</th>
            <th scope="col">Updated</th>
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((incident) => (
            <tr key={incident.id}>
              <td>
                <Link className="incident-title" to={`/incidents/${incident.id}`}>
                  {incident.title}
                </Link>
                <span className="incident-description">{incident.description}</span>
                <span className={`incident-source${incident.source === "simulated" ? " source-simulated" : ""}`}>
                  {incident.source === "simulated" ? "Simulated" : "Manual"}
                </span>
              </td>
              <td>{incident.service}</td>
              <td>
                <span className={`severity-text severity-${incident.severity.toLowerCase()}`}>
                  {incident.severity}
                </span>
              </td>
              <td>
                <span className={`status-label status-${incident.status.toLowerCase().replace(/\s+/g, "-")}`}>
                  {incident.status}
                </span>
              </td>
              <td className="date-cell">{formatDate(incident.updatedAt)}</td>
              <td>
                <div className="row-actions">
                  <Link className="text-action" to={`/incidents/${incident.id}/edit`}>Edit</Link>
                  <button
                    className="text-action text-danger"
                    disabled={deletingId === incident.id}
                    onClick={() => onDelete(incident)}
                    type="button"
                  >
                    {deletingId === incident.id ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
