const SCENARIOS = [
  "cpu-overload",
  "high-memory-utilization",
  "api-gateway-failure",
  "database-connection-failure",
  "normal-operation",
];

function validateSimulationInput(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must be an object" };
  }

  const unsupportedField = Object.keys(body).find((field) => field !== "scenario");
  if (unsupportedField) {
    return { error: `Unsupported field: ${unsupportedField}` };
  }

  if (typeof body.scenario !== "string" || !SCENARIOS.includes(body.scenario)) {
    return { error: `scenario must be one of: ${SCENARIOS.join(", ")}` };
  }

  return { data: { scenario: body.scenario } };
}

module.exports = { SCENARIOS, validateSimulationInput };
