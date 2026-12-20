const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const HttpError = require("../errors/HttpError");
const Incident = require("../models/Incident");

const SAMPLE_INTERVAL_MS = 1000;
const MAX_SAMPLES = 10;
const MAX_EVENTS = 6;

const SCENARIO_RULES = Object.freeze({
  "cpu-overload": {
    label: "CPU overload",
    service: "Compute service",
    metric: "cpuUtilization",
    displayName: "CPU utilization",
    unit: "%",
    threshold: 85,
    criticalAt: 95,
    recoveryBelow: 70,
    values: [38, 46, 61, 77, 86, 96, 93, 68, 61, 54],
    alertWhen: (value, threshold) => value > threshold,
    isHealthy: (value, rule) => value < rule.recoveryBelow,
    incidentTitle: "Simulated CPU overload",
    incidentDescription: "A CloudOps simulation generated an alert after CPU utilization exceeded the configured demo threshold. No production service was monitored or changed.",
  },
  "high-memory-utilization": {
    label: "High memory utilization",
    service: "Application service",
    metric: "memoryUtilization",
    displayName: "Memory utilization",
    unit: "%",
    threshold: 90,
    criticalAt: 96,
    recoveryBelow: 80,
    values: [52, 63, 72, 84, 92, 98, 94, 77, 73, 69],
    alertWhen: (value, threshold) => value > threshold,
    isHealthy: (value, rule) => value < rule.recoveryBelow,
    incidentTitle: "Simulated high memory utilization",
    incidentDescription: "A CloudOps simulation generated an alert after memory utilization exceeded the configured demo threshold. No production service was monitored or changed.",
  },
  "api-gateway-failure": {
    label: "API gateway failure",
    service: "API gateway",
    metric: "availability",
    displayName: "Gateway availability",
    unit: "%",
    threshold: 99,
    fixedSeverity: "Critical",
    recoveryBelow: null,
    values: [100, 100, 100, 0, 0, 100, 100, 100, 100, 100],
    alertWhen: (value, threshold) => value < threshold,
    isHealthy: (value, rule) => value >= rule.threshold,
    incidentTitle: "Simulated API gateway failure",
    incidentDescription: "A CloudOps simulation generated an alert when simulated API gateway availability dropped below the configured demo threshold. No production gateway was contacted or changed.",
  },
  "database-connection-failure": {
    label: "Database connection failure",
    service: "Database service",
    metric: "availableConnections",
    displayName: "Available connections",
    unit: "connections",
    threshold: 1,
    fixedSeverity: "Critical",
    recoveryBelow: null,
    values: [8, 8, 8, 0, 0, 8, 8, 8, 8, 8],
    alertWhen: (value) => value < 1,
    isHealthy: (value) => value >= 1,
    incidentTitle: "Simulated database connection failure",
    incidentDescription: "A CloudOps simulation generated an alert when simulated database connections became unavailable. No production database was contacted or changed.",
  },
  "normal-operation": {
    label: "Normal system operation",
    service: "CloudOps demo service",
    metric: "cpuUtilization",
    displayName: "CPU utilization",
    unit: "%",
    threshold: 85,
    criticalAt: 95,
    recoveryBelow: 70,
    values: [34, 39, 43, 41, 47, 45, 42, 38, 40, 36],
    alertWhen: (value, threshold) => value > threshold,
    isHealthy: (value, rule) => value < rule.recoveryBelow,
    incidentTitle: "",
    incidentDescription: "",
  },
});

function getOwnerId(userId) {
  if (typeof userId !== "string" || !/^[a-f\d]{24}$/i.test(userId)) {
    throw new HttpError(401, "UNAUTHORIZED", "A valid user identity is required");
  }
  return new mongoose.Types.ObjectId(userId);
}

function classifySeverity(rule, value) {
  if (rule.fixedSeverity) {
    return rule.fixedSeverity;
  }
  return Number.isFinite(rule.criticalAt) && value >= rule.criticalAt ? "Critical" : "High";
}

function severityRank(value) {
  return { Low: 1, Medium: 2, High: 3, Critical: 4 }[value] || 0;
}

function createSimulationService(config = {}) {
  const IncidentModel = config.IncidentModel || Incident;

  async function runSimulation(scenario, userId, startTime = Date.now()) {
    const rule = SCENARIO_RULES[scenario];
    if (!rule) {
      throw new Error("Simulation scenario was not validated");
    }

    const ownerId = getOwnerId(userId);
    const simulationId = randomUUID();
    const startedAt = new Date(startTime);
    const events = [];
    const telemetry = [];
    let alertRaised = false;
    let recoveryDetected = false;
    let severity = null;
    let incident = null;
    let healthyReadingsAfterAlert = 0;

    function addEvent(type, sequence, message, eventSeverity) {
      if (events.length >= MAX_EVENTS) {
        return;
      }
      events.push({
        id: `${simulationId}-${events.length + 1}`,
        type,
        timestamp: new Date(startTime + sequence * SAMPLE_INTERVAL_MS).toISOString(),
        ...(eventSeverity ? { severity: eventSeverity } : {}),
        ...(sequence > 0 ? { telemetrySequence: sequence } : {}),
        message,
      });
    }

    addEvent("simulation_started", 0, `${rule.label} simulation started.`);

    for (let index = 0; index < MAX_SAMPLES; index += 1) {
      const value = rule.values[index];
      const sequence = index + 1;
      const timestamp = new Date(startTime + sequence * SAMPLE_INTERVAL_MS).toISOString();
      const breached = rule.alertWhen(value, rule.threshold);
      const healthy = rule.isHealthy(value, rule);

      telemetry.push({
        sequence,
        timestamp,
        metric: rule.metric,
        label: rule.displayName,
        value,
        unit: rule.unit,
        threshold: rule.threshold,
        breached,
        state: breached ? "breached" : "normal",
      });

      if (breached && !alertRaised) {
        alertRaised = true;
        severity = classifySeverity(rule, value);
        addEvent(
          "alert_detected",
          sequence,
          `${rule.displayName} crossed its ${rule.threshold}${rule.unit} demo threshold.`,
          severity,
        );
        incident = await IncidentModel.create({
          title: rule.incidentTitle,
          description: rule.incidentDescription,
          service: rule.service,
          severity,
          status: "Open",
          source: "simulated",
          createdBy: ownerId,
        });
        addEvent(
          "incident_created",
          sequence,
          `A simulated ${severity.toLowerCase()} incident was created for this account.`,
          severity,
        );
      } else if (breached && alertRaised && !recoveryDetected) {
        const currentSeverity = classifySeverity(rule, value);
        if (severityRank(currentSeverity) > severityRank(severity)) {
          severity = currentSeverity;
          const updatedIncident = await IncidentModel.findOneAndUpdate(
            { _id: incident._id, createdBy: ownerId },
            { $set: { severity } },
            { new: true, runValidators: true },
          ).lean();
          if (updatedIncident) {
            incident = updatedIncident;
          }
          addEvent(
            "alert_escalated",
            sequence,
            `The simulated alert severity increased to ${severity}.`,
            severity,
          );
        }
        healthyReadingsAfterAlert = 0;
      } else if (alertRaised && !recoveryDetected) {
        healthyReadingsAfterAlert = healthy ? healthyReadingsAfterAlert + 1 : 0;
        if (healthyReadingsAfterAlert >= 2) {
          recoveryDetected = true;
          addEvent(
            "recovery_detected",
            sequence,
            "Simulated readings returned to the configured healthy range. This does not indicate a real service was repaired.",
            severity,
          );
        }
      }
    }

    addEvent(
      "simulation_completed",
      MAX_SAMPLES,
      recoveryDetected
        ? "Simulation completed; simulated recovery was detected."
        : alertRaised
          ? "Simulation completed; the simulated condition remained outside its recovery range."
          : "Simulation completed without an alert.",
    );

    return {
      simulationId,
      scenario,
      label: rule.label,
      startedAt: startedAt.toISOString(),
      completedAt: new Date(startTime + MAX_SAMPLES * SAMPLE_INTERVAL_MS).toISOString(),
      telemetry,
      events,
      incident: incident
        ? {
          id: String(incident._id),
          title: incident.title,
          severity: incident.severity,
          status: incident.status,
          source: incident.source,
          createdBy: String(incident.createdBy),
        }
        : null,
      summary: {
        sampleCount: telemetry.length,
        eventCount: events.length,
        alertTriggered: alertRaised,
        severity,
        recoveryDetected,
        systemStatus: recoveryDetected ? "Recovered (simulated)" : alertRaised ? "Alert active" : "Normal",
      },
    };
  }

  return { runSimulation };
}

module.exports = {
  MAX_EVENTS,
  MAX_SAMPLES,
  SCENARIO_RULES,
  createSimulationService,
};
