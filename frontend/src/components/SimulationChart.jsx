function getCoordinates(readings, threshold) {
  const values = readings.map((reading) => reading.value);
  const low = Math.min(...values, threshold);
  const high = Math.max(...values, threshold);
  const range = Math.max(high - low, 1);
  const padding = range * 0.18;
  const min = Math.max(0, low - padding);
  const max = high + padding || 1;
  const plot = { left: 44, right: 620, top: 20, bottom: 184 };
  const yFor = (value) => plot.bottom - ((value - min) / (max - min)) * (plot.bottom - plot.top);
  const points = readings.map((reading, index) => ({
    x: readings.length === 1
      ? (plot.left + plot.right) / 2
      : plot.left + (index / (readings.length - 1)) * (plot.right - plot.left),
    y: yFor(reading.value),
    reading,
  }));
  return { max, min, plot, points, thresholdY: yFor(threshold) };
}

export default function SimulationChart({ readings, threshold, metricLabel, unit }) {
  if (!readings.length) {
    return (
      <div className="simulation-chart-empty" role="status">
        Telemetry will appear here after the simulation starts.
      </div>
    );
  }

  const { max, min, plot, points, thresholdY } = getCoordinates(readings, threshold);
  const polyline = points.map(({ x, y }) => `${x},${y}`).join(" ");

  return (
    <div className="simulation-chart-wrap">
      <svg
        aria-label={`${metricLabel} simulated telemetry line chart with threshold at ${threshold}${unit}`}
        className="simulation-chart"
        preserveAspectRatio="none"
        role="img"
        viewBox="0 0 660 220"
      >
        <title>{metricLabel} simulated telemetry</title>
        <line className="chart-grid-line" x1={plot.left} x2={plot.right} y1={plot.top} y2={plot.top} />
        <line className="chart-grid-line" x1={plot.left} x2={plot.right} y1={(plot.top + plot.bottom) / 2} y2={(plot.top + plot.bottom) / 2} />
        <line className="chart-grid-line" x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} />
        <text className="chart-axis-label" textAnchor="end" x={plot.left - 8} y={plot.top + 4}>{max}{unit}</text>
        <text className="chart-axis-label" textAnchor="end" x={plot.left - 8} y={plot.bottom + 4}>{min}{unit}</text>
        <line className="chart-threshold" x1={plot.left} x2={plot.right} y1={thresholdY} y2={thresholdY} />
        <text className="chart-threshold-label" x={plot.right - 2} y={Math.max(12, thresholdY - 7)} textAnchor="end">
          Threshold {threshold}{unit}
        </text>
        {points.length > 1 && <polyline className="chart-series" points={polyline} />}
        {points.map(({ x, y, reading }) => (
          <circle
            className={reading.breached ? "chart-point chart-point-alert" : "chart-point"}
            cx={x}
            cy={y}
            key={reading.sequence}
            r="4"
          />
        ))}
        <text className="chart-axis-label" x={plot.left} y="210">Reading 1</text>
        <text className="chart-axis-label" textAnchor="end" x={plot.right} y="210">Reading {readings.length}</text>
      </svg>
      <div className="chart-legend">
        <span><i className="legend-metric" />Simulated {metricLabel}</span>
        <span><i className="legend-threshold" />Configured threshold</span>
      </div>
    </div>
  );
}
