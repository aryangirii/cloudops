import { getSeverityChartData } from "./severityChartData";

export default function SeverityChart({ counts }) {
  const { rows, total } = getSeverityChartData(counts);

  return (
    <section aria-labelledby="severity-chart-title" className="content-panel severity-chart">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Incident distribution</p>
          <h2 id="severity-chart-title">Incidents by severity</h2>
        </div>
        <span className="chart-total">{total} total</span>
      </div>
      {total === 0 ? (
        <p className="chart-empty">No incidents to display by severity.</p>
      ) : (
        <div className="severity-chart-list">
          {rows.map(({ severity, count, percentage }) => (
            <div className="severity-chart-row" key={severity}>
              <span className={`severity-text severity-${severity.toLowerCase()}`}>{severity}</span>
              <span aria-hidden="true" className="severity-track">
                <span className="severity-bar" style={{ width: `${percentage}%` }} />
              </span>
              <strong>{count}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
