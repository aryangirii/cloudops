import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import IncidentFilters from "../components/IncidentFilters";
import IncidentTable from "../components/IncidentTable";
import StatCard from "../components/StatCard";
import { EmptyState, ErrorState, LoadingState } from "../components/FeedbackState";
import { useIncidents } from "../hooks/useIncidents";
import { deleteIncident } from "../services/incidentService";

const DEFAULT_FILTERS = {
  search: "",
  status: "",
  severity: "",
  service: "",
  sortBy: "createdAt",
  sortOrder: "desc",
  limit: 25,
  offset: 0,
};

export default function IncidentsPage() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [deletingId, setDeletingId] = useState("");
  const [actionError, setActionError] = useState("");
  const { error, incidents, loading, pagination, refresh, stats } = useIncidents(filters);
  const hasPreviousPage = pagination.offset > 0;
  const hasNextPage = incidents.length === pagination.limit;

  useEffect(() => {
    if (!loading && !error && incidents.length === 0 && filters.offset > 0) {
      setFilters((current) => ({
        ...current,
        offset: Math.max(0, current.offset - current.limit),
      }));
    }
  }, [loading, error, incidents.length, filters.offset, filters.limit]);

  function applyFilters(nextFilters) {
    setFilters({ ...nextFilters, offset: 0 });
  }

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
  }

  async function handleDelete(incident) {
    if (!window.confirm(`Delete "${incident.title}"? This cannot be undone.`)) {
      return;
    }
    setDeletingId(incident.id);
    setActionError("");
    try {
      await deleteIncident(incident.id);
      await refresh();
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setDeletingId("");
    }
  }

  function movePage(delta) {
    setFilters((current) => ({
      ...current,
      offset: Math.max(0, current.offset + delta * current.limit),
    }));
  }

  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Operations</p>
          <h1>Incidents</h1>
          <p className="page-description">Search, review, and manage your incident records.</p>
        </div>
        <Link className="button button-primary" to="/incidents/new">Create incident</Link>
      </div>

      <section className="stats-grid" aria-label="Incident statistics">
        <StatCard label="Total incidents" value={stats?.total ?? "—"} detail="Your incident records" />
        <StatCard label="Open" value={stats?.byStatus.Open ?? "—"} tone="accent" />
        <StatCard label="In progress" value={stats?.byStatus["In Progress"] ?? "—"} />
        <StatCard label="Resolved" value={stats?.byStatus.Resolved ?? "—"} />
      </section>
      <section className="severity-summary" aria-label="Incidents by severity">
        <h2>By severity</h2>
        <div className="severity-grid">
          {["Critical", "High", "Medium", "Low"].map((severity) => (
            <div className="severity-total" key={severity}>
              <span>{severity}</span>
              <strong>{stats?.bySeverity[severity] ?? "—"}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="content-panel">
        <div className="section-heading">
          <div>
            <h2>Incidents</h2>
            <p>Search and refine your incident records.</p>
          </div>
          <span className="result-count">{stats ? `${stats.total} total` : "Loading totals…"}</span>
        </div>
        <IncidentFilters
          key={JSON.stringify(filters)}
          filters={filters}
          loading={loading}
          onApply={applyFilters}
          onReset={resetFilters}
        />
        {actionError && <ErrorState message={actionError} />}
        {error ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : loading && incidents.length === 0 ? (
          <LoadingState label="Loading incidents and statistics…" />
        ) : incidents.length === 0 ? (
          <EmptyState
            title={filters.search || filters.status || filters.severity || filters.service
              ? "No matching incidents"
              : "No incidents yet"}
            description={filters.search || filters.status || filters.severity || filters.service
              ? "Adjust your filters or search for a different term."
              : "Create an incident to start tracking service response."}
            action={!(filters.search || filters.status || filters.severity || filters.service)
              && <Link className="button button-primary" to="/incidents/new">Create incident</Link>}
          />
        ) : (
          <>
            <IncidentTable incidents={incidents} onDelete={handleDelete} deletingId={deletingId} />
            <div className="pagination">
              <span>
                Showing {pagination.offset + 1}–{pagination.offset + incidents.length}
              </span>
              <div className="pagination-actions">
                <button
                  className="button button-secondary"
                  disabled={!hasPreviousPage || loading}
                  onClick={() => movePage(-1)}
                  type="button"
                >
                  Previous
                </button>
                <button
                  className="button button-secondary"
                  disabled={!hasNextPage || loading}
                  onClick={() => movePage(1)}
                  type="button"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
