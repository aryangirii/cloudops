import { Link } from "react-router-dom";
import { ErrorState, LoadingState } from "../components/FeedbackState";
import SeverityChart from "../components/SeverityChart";
import StatCard from "../components/StatCard";
import { useIncidentStats } from "../hooks/useIncidentStats";

export default function OverviewPage() {
  const { error, loading, refresh, stats } = useIncidentStats();

  return (
    <div className="dashboard-page overview-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Operations</p>
          <h1>Overview</h1>
          <p className="page-description">A current view of your incident response.</p>
        </div>
        <Link className="button button-primary" to="/incidents/new">Create incident</Link>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : loading && !stats ? (
        <LoadingState label="Loading incident statistics…" />
      ) : (
        <>
          <section aria-label="Incident statistics" className="stats-grid">
            <StatCard detail="Your incident records" label="Total incidents" value={stats?.total ?? "—"} />
            <StatCard label="Open" tone="accent" value={stats?.byStatus.Open ?? "—"} />
            <StatCard label="In progress" value={stats?.byStatus["In Progress"] ?? "—"} />
            <StatCard label="Resolved" value={stats?.byStatus.Resolved ?? "—"} />
          </section>
          <SeverityChart counts={stats?.bySeverity} />
          <div className="overview-footer">
            <p>Review and manage your incident records.</p>
            <Link className="text-action" to="/incidents">View incidents</Link>
          </div>
        </>
      )}
    </div>
  );
}
