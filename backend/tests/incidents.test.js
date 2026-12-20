const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Incident = require("../src/models/Incident");
const createIncidentRouter = require("../src/routes/incident.routes");
const errorHandler = require("../src/middleware/errorHandler");
const notFound = require("../src/middleware/notFound");
const { jwtAudience, jwtIssuer } = require("../src/config/env");

const TEST_SECRET = "incident-tests-use-this-secret-with-at-least-32-bytes";
const USER_ONE = "111111111111111111111111";
const USER_TWO = "222222222222222222222222";
const activeServers = new Set();

function incidentRecord(attributes, id) {
  const now = new Date();
  return {
    _id: id,
    title: attributes.title,
    description: attributes.description,
    service: attributes.service,
    severity: attributes.severity,
    status: attributes.status || "Open",
    createdBy: String(attributes.createdBy),
    createdAt: attributes.createdAt || now,
    updatedAt: attributes.updatedAt || now,
  };
}

function matches(record, filter) {
  for (const [field, expected] of Object.entries(filter)) {
    if (field === "$or") {
      if (!expected.some((clause) => clause[Object.keys(clause)[0]].test(record[Object.keys(clause)[0]]))) {
        return false;
      }
    } else if (String(record[field]) !== String(expected)) {
      return false;
    }
  }
  return true;
}

function createIncidentModel(seed = []) {
  const records = seed.map((record, index) =>
    incidentRecord(record, record._id || String(index + 1).padStart(24, "0")),
  );
  let nextId = records.length + 1;
  const model = {
    records,
    lastAggregatePipeline: null,
    lastFindFilter: null,
    async create(attributes) {
      const record = incidentRecord(attributes, String(nextId++).padStart(24, "0"));
      records.push(record);
      return { ...record };
    },
    find(filter) {
      model.lastFindFilter = filter;
      let sortSpec = {};
      let skip = 0;
      let limit = 50;
      const query = {
        sort(spec) {
          sortSpec = spec;
          return query;
        },
        skip(amount) {
          skip = amount;
          return query;
        },
        limit(amount) {
          limit = amount;
          return query;
        },
        async lean() {
          const result = records.filter((record) => matches(record, filter));
          const [[field, direction]] = Object.entries(sortSpec);
          result.sort((left, right) => {
            const comparison = String(left[field]).localeCompare(String(right[field]));
            return comparison === 0
              ? String(left._id).localeCompare(String(right._id)) * direction
              : comparison * direction;
          });
          return result.slice(skip, skip + limit).map((record) => ({ ...record }));
        },
      };
      return query;
    },
    findOne(filter) {
      return {
        lean: async () => {
          const record = records.find((candidate) => matches(candidate, filter));
          return record ? { ...record } : null;
        },
      };
    },
    findOneAndUpdate(filter, update) {
      return {
        lean: async () => {
          const record = records.find((candidate) => matches(candidate, filter));
          if (!record) {
            return null;
          }
          Object.assign(record, update.$set, { updatedAt: new Date() });
          return { ...record };
        },
      };
    },
    findOneAndDelete(filter) {
      return {
        lean: async () => {
          const index = records.findIndex((candidate) => matches(candidate, filter));
          if (index < 0) {
            return null;
          }
          return records.splice(index, 1)[0];
        },
      };
    },
    async aggregate(pipeline) {
      model.lastAggregatePipeline = pipeline;
      const ownerId = pipeline[0].$match.createdBy;
      const owned = records.filter((record) => record.createdBy === String(ownerId));
      const groupBy = (field) => {
        const counts = new Map();
        for (const record of owned) {
          counts.set(record[field], (counts.get(record[field]) || 0) + 1);
        }
        return [...counts].map(([_id, count]) => ({ _id, count }));
      };
      return [{
        total: owned.length ? [{ count: owned.length }] : [],
        byStatus: groupBy("status"),
        bySeverity: groupBy("severity"),
      }];
    },
  };

  return model;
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

async function createHarness(seed = []) {
  const IncidentModel = createIncidentModel(seed);
  const app = express();
  app.use(express.json());
  app.use(
    "/api/incidents",
    createIncidentRouter({ IncidentModel, jwtSecret: TEST_SECRET }),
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
    baseUrl: `http://127.0.0.1:${server.address().port}/api/incidents`,
    async request(path, options = {}) {
      const headers = { ...options.headers };
      if (options.token !== null) {
        headers.authorization = `Bearer ${options.token || tokenFor(USER_ONE)}`;
      }
      if (options.body !== undefined) {
        headers["content-type"] = "application/json";
      }
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...options,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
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
    [...activeServers].map(
      (server) =>
        new Promise((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
  activeServers.clear();
  assert.equal(mongoose.connection.readyState, 0);
});

test("Incident schema declares enums, owner, immutable ownership, and timestamps", () => {
  const schema = Incident.schema;

  assert.deepEqual(schema.path("severity").enumValues, ["Critical", "High", "Medium", "Low"]);
  assert.deepEqual(schema.path("status").enumValues, ["Open", "In Progress", "Resolved"]);
  assert.equal(schema.path("status").defaultValue, "Open");
  assert.equal(schema.path("createdBy").options.ref, "User");
  assert.equal(schema.path("createdBy").options.immutable, true);
  assert.equal(schema.options.timestamps, true);
});

test("all incident routes require authentication", async () => {
  const harness = await createHarness();
  try {
    for (const [method, path, body] of [
      ["GET", "/", undefined],
      ["POST", "/", { title: "x" }],
      ["GET", "/stats", undefined],
      ["GET", "/000000000000000000000001", undefined],
      ["PATCH", "/000000000000000000000001", { status: "Resolved" }],
      ["DELETE", "/000000000000000000000001", undefined],
    ]) {
      const { response, body: result } = await harness.request(path, {
        method,
        body,
        token: null,
      });
      assert.equal(response.status, 401);
      assert.equal(result.error, "UNAUTHORIZED");
    }
  } finally {
    await harness.close();
  }
});

test("users can create, read, update, and delete only their own incidents", async () => {
  const foreign = {
    title: "Other user's incident",
    description: "Private details",
    service: "payments",
    severity: "Critical",
    status: "Open",
    createdBy: USER_TWO,
  };
  const harness = await createHarness([foreign]);
  try {
    const created = await harness.request("/", {
      method: "POST",
      body: {
        title: "API outage",
        description: "Requests are timing out",
        service: "api",
        severity: "High",
      },
    });
    const ownId = created.body.data.incident.id;
    const foreignId = harness.IncidentModel.records[0]._id;

    assert.equal(created.response.status, 201);
    assert.equal(created.body.data.incident.status, "Open");
    assert.equal(created.body.data.incident.createdBy, USER_ONE);

    const ownRead = await harness.request(`/${ownId}`);
    assert.equal(ownRead.response.status, 200);
    assert.equal(ownRead.body.data.incident.title, "API outage");

    for (const [method, body] of [
      ["GET", undefined],
      ["PATCH", { title: "Unauthorized edit" }],
      ["DELETE", undefined],
    ]) {
      const { response } = await harness.request(`/${foreignId}`, { method, body });
      assert.equal(response.status, 404);
    }

    const protectedUpdate = await harness.request(`/${ownId}`, {
      method: "PATCH",
      body: { status: "Resolved", createdBy: USER_TWO },
    });
    assert.equal(protectedUpdate.response.status, 400);
    assert.equal(harness.IncidentModel.records[1].createdBy, USER_ONE);

    const updated = await harness.request(`/${ownId}`, {
      method: "PATCH",
      body: { status: "Resolved", title: "API recovered" },
    });
    assert.equal(updated.response.status, 200);
    assert.equal(updated.body.data.incident.status, "Resolved");
    assert.equal(updated.body.data.incident.title, "API recovered");

    const deleted = await harness.request(`/${ownId}`, { method: "DELETE" });
    assert.equal(deleted.response.status, 200);
    assert.equal(deleted.body.data.deleted, true);
    assert.equal(harness.IncidentModel.records.length, 1);
  } finally {
    await harness.close();
  }
});

test("incident field length limits accept their maximums and reject values beyond them", async () => {
  const harness = await createHarness();
  try {
    const accepted = await harness.request("/", {
      method: "POST",
      body: {
        title: "t".repeat(160),
        description: "d".repeat(10000),
        service: "s".repeat(100),
        severity: "Critical",
      },
    });

    assert.equal(accepted.response.status, 201);

    for (const body of [
      { title: "t".repeat(161) },
      { description: "d".repeat(10001) },
      { service: "s".repeat(101) },
    ]) {
      const { response, body: result } = await harness.request("/", {
        method: "POST",
        body: {
          title: "Valid title",
          description: "Valid description",
          service: "api",
          severity: "Low",
          ...body,
        },
      });
      assert.equal(response.status, 400);
      assert.equal(result.error, "INVALID_INPUT");
    }

    assert.equal(harness.IncidentModel.records.length, 1);
  } finally {
    await harness.close();
  }
});

test("list supports owner-scoped filtering, escaped search, and allowlisted sorting", async () => {
  const harness = await createHarness([
    {
      title: "Timeout beta",
      description: "api timeout",
      service: "api",
      severity: "High",
      status: "Open",
      createdBy: USER_ONE,
    },
    {
      title: "Timeout alpha",
      description: "gateway timeout",
      service: "api",
      severity: "High",
      status: "Open",
      createdBy: USER_ONE,
    },
    {
      title: "Timeout foreign",
      description: "api timeout",
      service: "api",
      severity: "High",
      status: "Open",
      createdBy: USER_TWO,
    },
    {
      title: "Literal .* characters",
      description: "Regex text",
      service: "api",
      severity: "Low",
      status: "In Progress",
      createdBy: USER_ONE,
    },
  ]);
  try {
    const filtered = await harness.request(
      "/?status=Open&severity=High&service=api&search=timeout&sortBy=title&sortOrder=asc",
    );
    assert.equal(filtered.response.status, 200);
    assert.deepEqual(
      filtered.body.data.incidents.map((incident) => incident.title),
      ["Timeout alpha", "Timeout beta"],
    );
    assert.deepEqual(filtered.body.data.pagination, { limit: 50, offset: 0 });

    const literalSearch = await harness.request("/?search=.*");
    assert.deepEqual(
      literalSearch.body.data.incidents.map((incident) => incident.title),
      ["Literal .* characters"],
    );

    const maxLengthSearch = await harness.request(`/?search=${"x".repeat(200)}&service=${"s".repeat(100)}`);
    assert.equal(maxLengthSearch.response.status, 200);
  } finally {
    await harness.close();
  }
});

test("incident list pagination applies defaults, bounds results, and returns stable pages", async () => {
  const records = Array.from({ length: 105 }, (_value, index) => ({
    title: `Incident ${String(index).padStart(3, "0")}`,
    description: "Generated test incident",
    service: "api",
    severity: "Low",
    status: "Open",
    createdBy: USER_ONE,
  }));
  const harness = await createHarness(records);
  try {
    const firstPage = await harness.request("/");
    assert.equal(firstPage.response.status, 200);
    assert.equal(firstPage.body.data.incidents.length, 50);
    assert.deepEqual(firstPage.body.data.pagination, { limit: 50, offset: 0 });

    const secondPage = await harness.request("/?limit=2&offset=2&sortBy=title&sortOrder=asc");
    assert.deepEqual(
      secondPage.body.data.incidents.map((incident) => incident.title),
      ["Incident 002", "Incident 003"],
    );
    assert.deepEqual(secondPage.body.data.pagination, { limit: 2, offset: 2 });

    const maxPage = await harness.request("/?limit=100");
    assert.equal(maxPage.body.data.incidents.length, 100);
    assert.equal(maxPage.body.data.pagination.limit, 100);
  } finally {
    await harness.close();
  }
});

test("invalid ids, fields, enum values, filters, and query operators return 400", async () => {
  const harness = await createHarness();
  try {
    for (const [method, path, body] of [
      ["POST", "/", { title: "x", description: "y", service: "api", severity: "Urgent" }],
      ["POST", "/", { title: "x", description: "y", service: "api", severity: "Low", createdBy: USER_TWO }],
      ["POST", "/", { title: " ", description: "y", service: "api", severity: "Low" }],
      ["PATCH", "/000000000000000000000001", { status: "Unknown" }],
      ["PATCH", "/000000000000000000000001", { $set: { status: "Resolved" } }],
      ["PATCH", "/000000000000000000000001", {}],
      ["GET", "/not-an-object-id", undefined],
      ["PATCH", "/not-an-object-id", { status: "Resolved" }],
      ["DELETE", "/not-an-object-id", undefined],
    ]) {
      const { response, body: result } = await harness.request(path, { method, body });
      assert.equal(response.status, 400);
      assert.equal(result.error, "INVALID_INPUT");
    }

    for (const path of [
      "/?severity=Critical&severity=Low",
      "/?sortBy=createdBy",
      "/?sortOrder=sideways",
      "/?status%5B%24ne%5D=Open",
      "/?unsupported=value",
      "/?limit=0",
      "/?limit=101",
      "/?limit=1.5",
      "/?limit=1&limit=2",
      "/?offset=-1",
      "/?offset=10001",
      "/?offset=1.5",
      `/?search=${"x".repeat(201)}`,
      `/?service=${"s".repeat(101)}`,
    ]) {
      const { response, body } = await harness.request(path);
      assert.equal(response.status, 400);
      assert.equal(body.error, "INVALID_INPUT");
    }

    assert.equal(harness.IncidentModel.records.length, 0);
  } finally {
    await harness.close();
  }
});

test("empty lists and statistics return stable zero-filled values for the caller", async () => {
  const harness = await createHarness();
  try {
    const list = await harness.request("/");
    const stats = await harness.request("/stats");

    assert.deepEqual(list.body.data.incidents, []);
    assert.deepEqual(stats.body.data, {
      total: 0,
      byStatus: { Open: 0, "In Progress": 0, Resolved: 0 },
      bySeverity: { Critical: 0, High: 0, Medium: 0, Low: 0 },
    });
  } finally {
    await harness.close();
  }
});

test("valid JWTs with non-ObjectId subjects are rejected before querying", async () => {
  const harness = await createHarness();
  try {
    const invalidSubjectToken = jwt.sign({}, TEST_SECRET, {
      algorithm: "HS256",
      subject: "not-an-object-id",
      issuer: jwtIssuer,
      audience: jwtAudience,
      expiresIn: "1h",
    });
    const { response, body } = await harness.request("/", {
      token: invalidSubjectToken,
    });

    assert.equal(response.status, 401);
    assert.equal(body.error, "UNAUTHORIZED");
    assert.equal(harness.IncidentModel.lastFindFilter, null);
  } finally {
    await harness.close();
  }
});

test("stats are served before the dynamic id route and aggregate only the caller's records", async () => {
  const harness = await createHarness([
    {
      title: "Incident one",
      description: "Details",
      service: "api",
      severity: "Critical",
      status: "Open",
      createdBy: USER_ONE,
    },
    {
      title: "Incident two",
      description: "Details",
      service: "api",
      severity: "High",
      status: "Resolved",
      createdBy: USER_ONE,
    },
    {
      title: "Foreign incident",
      description: "Details",
      service: "database",
      severity: "Critical",
      status: "Open",
      createdBy: USER_TWO,
    },
  ]);
  try {
    const { response, body } = await harness.request("/stats");

    assert.equal(response.status, 200);
    assert.deepEqual(body.data, {
      total: 2,
      byStatus: { Open: 1, "In Progress": 0, Resolved: 1 },
      bySeverity: { Critical: 1, High: 1, Medium: 0, Low: 0 },
    });
    assert.equal(
      String(harness.IncidentModel.lastAggregatePipeline[0].$match.createdBy),
      USER_ONE,
    );
    assert.equal(mongoose.connection.readyState, 0);
  } finally {
    await harness.close();
  }
});
