import test from "node:test";
import assert from "node:assert/strict";
import { getSeverityChartData } from "../src/components/severityChartData.js";

test("maps API severity counts to proportional chart rows", () => {
  assert.deepEqual(getSeverityChartData({
    Critical: 2,
    High: 1,
    Medium: 0,
    Low: 1,
  }), {
    total: 4,
    rows: [
      { severity: "Critical", count: 2, percentage: 50 },
      { severity: "High", count: 1, percentage: 25 },
      { severity: "Medium", count: 0, percentage: 0 },
      { severity: "Low", count: 1, percentage: 25 },
    ],
  });
});

test("uses zero-valued chart rows when API severity data is empty", () => {
  assert.deepEqual(getSeverityChartData(), {
    total: 0,
    rows: [
      { severity: "Critical", count: 0, percentage: 0 },
      { severity: "High", count: 0, percentage: 0 },
      { severity: "Medium", count: 0, percentage: 0 },
      { severity: "Low", count: 0, percentage: 0 },
    ],
  });
});
