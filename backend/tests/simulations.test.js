const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const createSimulationRouter = require("../src/routes/simulation.routes");
const errorHandler = require("../src/middleware/errorHandler");
const notFound = require("../src/middleware/notFound");
const Incident = require("../src/models/Incident");
const { jwtAudience, jwtIssuer } = require("../src/config/env");

const TEST_SECRET = "simulation-tests-use-this-secret-with-at-least-32-bytes";
const USER_ONE = "111111111111111111111111";
const USER_TWO = "222222222222222222222222";
const SCENARIOS = [
  "cpu-overload",
  "high-memory-utilization",
  "api-gateway-failure",
  "database-connection-failure",
  "normal-operation",
];
const activeServers = new Set();

function createIncidentModel() {
  const records = [];
  let nextId = 1;
  return {
    records,
    async create(attributes) {
      const record = {
        ...attributes,
        _id: String(nextId++).padStart(24, "0"),
        createdBy: String(attributes.createdBy),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      records.push(record);
      return { ...record };
    },
    findOneAndUpdate(filter, update) {
      return {
        lean: async () => {
          const record = records.find(
            (candidate) =>
              candidate._id === String(filter._id)
              && candidate.createdBy === String(filter.createdBy),
          );
          if (!record) {
            return null;
          }
          Object.assign(record, update.$set, { updatedAt: new Date() });
          return { ...record };
        },
      };
    },
  };
}

function tokenFor(userId) {
  return jwt.sign({}, TEST_SECRET, {
    algorithm: "HS256",
    subject: userId,
    issuer: jwtIssuer,
    audience: jwtAudience,
    expiresIn: "1h",
  });
}

async function createHarness() {
  const IncidentModel = createIncidentModel();
  const app = express();
  app.use(express.json());
  app.use(
    "/api/simulations",
    createSimulationRouter({ IncidentModel, jwtSecret: TEST_SECRET }),
  );
  app.use(notFound);
  app.use(errorHandler);

  const server = app.listen(0, "127.0.0.1");
  activeServers.add(server);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  return {
    IncidentModel,
    async request(body, { userId = USER_ONE, authenticated = true } = {}) {
      const headers = { "content-type": "application/json" };
      if (authenticated) {
        headers.authorization = `Bearer ${tokenFor(userId)}`;
      }
      const response = await fetch(
        `http://127.0.0.1:${server.address().port}/api/simulations/run`,
        { method: "POST", headers, body: JSON.stringify(body) },
      );
      return { response, body: await response.json() };
    },
    async close() {
      activeServers.delete(server);
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

before(() => {
  assert.equal(mongoose.connection.readyState, 0);
  assert.equal(activeServers.size, 0);
});

after(async () => {
  await Promise.all(
    [...activeServers].map((server) =>
      new Promise((resolve) => server.close(() => resolve()))),
  );
  activeServers.clear();
  assert.equal(mongoose.connection.readyState, 0);
});

test("Incident source is backward-compatible and defaults to manual", () => {
  const source = Incident.schema.path("source");
  assert.deepEqual(source.enumValues, ["manual", "simulated"]);
  assert.equal(source.defaultValue, "manual");
});

test("CPU and memory scenarios detect threshold breaches and classify severity", async () => {
  for (const [scenario, expectedSeverity] of [
    ["cpu-overload", "Critical"],
    ["high-memory-utilization", "Critical"],
  ]) {
    const harness = await createHarness();
    try {
      const { response, body } = await harness.request({ scenario });
      const simulation = body.data.simulation;
      assert.equal(response.status, 200);
      assert.equal(simulation.summary.alertTriggered, true);
      assert.equal(simulation.summary.severity, expectedSeverity);
      assert.ok(simulation.telemetry.some((reading) => reading.breached));
      assert.equal(harness.IncidentModel.records.length, 1);
      assert.equal(harness.IncidentModel.records[0].source, "simulated");
    } finally {
      await harness.close();
    }
  }
});

test("gateway and database failures generate one owned alert incident and detect simulated recovery", async () => {
  for (const scenario of ["api-gateway-failure", "database-connection-failure"]) {
    const harness = await createHarness();
    try {
      const { response, body } = await harness.request({ scenario }, { userId: USER_TWO });
      const simulation = body.data.simulation;
      assert.equal(response.status, 200);
      assert.equal(simulation.summary.alertTriggered, true);
      assert.equal(simulation.summary.recoveryDetected, true);
      assert.equal(simulation.summary.severity, "Critical");
      assert.equal(simulation.incident.createdBy, USER_TWO);
      assert.equal(harness.IncidentModel.records.length, 1);
      assert.equal(harness.IncidentModel.records[0].createdBy, USER_TWO);
      assert.equal(
        simulation.events.filter((event) => event.type === "incident_created").length,
        1,
      );
      assert.equal(
        simulation.events.filter((event) => event.type === "recovery_detected").length,
        1,
      );
      assert.match(simulation.events.find((event) => event.type === "recovery_detected").message, /does not indicate a real service was repaired|No production/);
    } finally {
      await harness.close();
    }
  }
});

test("normal operation has no alert or incident and output stays bounded and chronological", async () => {
  const harness = await createHarness();
  try {
    const { response, body } = await harness.request({ scenario: "normal-operation" });
    const simulation = body.data.simulation;
    assert.equal(response.status, 200);
    assert.equal(simulation.summary.alertTriggered, false);
    assert.equal(simulation.summary.recoveryDetected, false);
    assert.equal(simulation.incident, null);
    assert.equal(harness.IncidentModel.records.length, 0);
    assert.equal(simulation.telemetry.length, 10);
    assert.ok(simulation.events.length <= 6);
    assert.deepEqual(
      simulation.telemetry.map(({ timestamp }) => timestamp),
      [...simulation.telemetry.map(({ timestamp }) => timestamp)].sort(),
    );
  } finally {
    await harness.close();
  }
});

test("CPU alert creates at most one incident for the run and records recovery once", async () => {
  const harness = await createHarness();
  try {
    const { body } = await harness.request({ scenario: "cpu-overload" });
    const simulation = body.data.simulation;
    assert.equal(harness.IncidentModel.records.length, 1);
    assert.equal(simulation.events.filter((event) => event.type === "alert_detected").length, 1);
    assert.equal(simulation.events.filter((event) => event.type === "incident_created").length, 1);
    assert.equal(simulation.events.filter((event) => event.type === "recovery_detected").length, 1);
  } finally {
    await harness.close();
  }
});

test("simulation endpoint requires authentication and rejects invalid or unsafe input", async () => {
  const harness = await createHarness();
  try {
    const unauthorized = await harness.request(
      { scenario: "cpu-overload" },
      { authenticated: false },
    );
    assert.equal(unauthorized.response.status, 401);
    assert.equal(unauthorized.body.error, "UNAUTHORIZED");

    for (const body of [
      {},
      { scenario: "unknown" },
      { scenario: ["cpu-overload"] },
      { scenario: "normal-operation", userId: USER_TWO },
    ]) {
      const { response, body: result } = await harness.request(body);
      assert.equal(response.status, 400);
      assert.equal(result.error, "INVALID_INPUT");
    }
    const invalidJsonValue = await harness.request(null);
    assert.equal(invalidJsonValue.response.status, 400);
    assert.equal(invalidJsonValue.body.error, "INVALID_JSON");
    assert.equal(harness.IncidentModel.records.length, 0);
  } finally {
    await harness.close();
  }
});

test("simulation runs without opening a MongoDB connection", async () => {
  const harness = await createHarness();
  try {
    await harness.request({ scenario: "normal-operation" });
    assert.equal(mongoose.connection.readyState, 0);
  } finally {
    await harness.close();
  }
});
