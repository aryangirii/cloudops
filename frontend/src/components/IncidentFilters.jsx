import { useState } from "react";

const STATUSES = ["Open", "In Progress", "Resolved"];
const SEVERITIES = ["Critical", "High", "Medium", "Low"];
const SORT_FIELDS = [
  ["createdAt", "Date created"],
  ["updatedAt", "Last updated"],
  ["title", "Title"],
  ["service", "Service"],
  ["severity", "Severity"],
  ["status", "Status"],
];

export default function IncidentFilters({ filters, loading, onApply, onReset }) {
  const [advancedOpen, setAdvancedOpen] = useState(Boolean(
    filters.severity || filters.service || filters.sortBy !== "createdAt"
    || filters.sortOrder !== "desc" || filters.limit !== 25,
  ));

  function handleSubmit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    onApply({
      search: formData.get("search").trim(),
      status: formData.get("status"),
      severity: formData.get("severity"),
      service: formData.get("service").trim(),
      sortBy: formData.get("sortBy"),
      sortOrder: formData.get("sortOrder"),
      limit: Number(formData.get("limit")),
    });
  }

  return (
    <form className="filter-toolbar" onSubmit={handleSubmit}>
      <div className="filter-toolbar-main">
        <label className="filter-search">
          <span className="sr-only">Search incidents</span>
          <input
            defaultValue={filters.search}
            name="search"
            placeholder="Search incidents"
            type="search"
          />
        </label>
        <label className="filter-status">
          <span className="sr-only">Filter by status</span>
          <select defaultValue={filters.status} name="status">
            <option value="">All statuses</option>
            {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <button
          aria-expanded={advancedOpen}
          className="button button-secondary button-compact"
          onClick={() => setAdvancedOpen((open) => !open)}
          type="button"
        >
          {advancedOpen ? "Hide filters" : "More filters"}
        </button>
        <button className="button button-primary button-compact" disabled={loading} type="submit">
          Apply
        </button>
        <button className="button button-secondary button-compact" disabled={loading} onClick={onReset} type="button">
          Reset
        </button>
      </div>
      <div aria-label="Advanced incident filters" className="advanced-filters" hidden={!advancedOpen}>
        <label>
          Severity
          <select defaultValue={filters.severity} name="severity">
            <option value="">All severities</option>
            {SEVERITIES.map((severity) => <option key={severity} value={severity}>{severity}</option>)}
          </select>
        </label>
        <label>
          Service
          <input defaultValue={filters.service} maxLength={100} name="service" placeholder="All services" />
        </label>
        <label>
          Sort by
          <select defaultValue={filters.sortBy} name="sortBy">
            {SORT_FIELDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>
          Order
          <select defaultValue={filters.sortOrder} name="sortOrder">
            <option value="desc">Newest first</option>
            <option value="asc">Oldest first</option>
          </select>
        </label>
        <label>
          Per page
          <select defaultValue={filters.limit} name="limit">
            {[10, 25, 50, 100].map((limit) => <option key={limit} value={limit}>{limit}</option>)}
          </select>
        </label>
      </div>
    </form>
  );
}
