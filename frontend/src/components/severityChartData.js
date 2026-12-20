export const SEVERITIES = ["Critical", "High", "Medium", "Low"];

export function getSeverityChartData(counts = {}) {
  const rows = SEVERITIES.map((severity) => ({
    severity,
    count: Number.isFinite(counts[severity]) ? counts[severity] : 0,
  }));
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return {
    total,
    rows: rows.map((row) => ({
      ...row,
      percentage: total ? (row.count / total) * 100 : 0,
    })),
  };
}
