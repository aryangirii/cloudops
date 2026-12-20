const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const express = require("express");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const createAuthRouter = require("../src/routes/auth.routes");
const errorHandler = require("../src/middleware/errorHandler");
const notFound = require("../src/middleware/notFound");
const { jwtAudience, jwtIssuer } = require("../src/config/env");

const TEST_SECRET = "unit-test-secret-that-is-at-least-32-bytes-long";
const activeServers = new Set();

function createUserModel() {
  const users = new Map();
  let nextId = 1;

  return {
    users,
    async create(attributes) {
      if ([...users.values()].some((user) => user.email === attributes.email)) {
        const error = new Error("duplicate key");
        error.code = 11000;
        throw error;
      }

      const user = {
        _id: String(nextId++),
        ...attributes,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      users.set(user._id, user);
      return user;
    },
    findOne(filter) {
      const user = [...users.values()].find((candidate) => candidate.email === filter.email) || null;
      return {
        select: async () => user,
      };
    },
    async findById(id) {
      return users.get(id) || null;
    },
  };
}

async function createHarness(options = {}) {
  const UserModel = options.UserModel || createUserModel();
  const app = express();
  app.use(express.json());
  app.use(
    "/api/auth",
    createAuthRouter({
      UserModel,
      jwtSecret: options.jwtSecret === undefined ? TEST_SECRET : options.jwtSecret,
    }),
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
    UserModel,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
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

test("User schema normalizes unique emails and keeps password hashes private", () => {
  const emailPath = User.schema.path("email");
  const passwordHashPath = User.schema.path("passwordHash");
  const user = new User({
    name: " Test User ",
    email: " TEST@example.com ",
    passwordHash: "private-hash",
  });
  const serialized = user.toJSON();

  assert.equal(emailPath.options.lowercase, true);
  assert.equal(emailPath.options.trim, true);
  assert.equal(emailPath.options.unique, true);
  assert.equal(passwordHashPath.options.select, false);
  assert.equal(User.schema.options.timestamps, true);
  assert.equal(user.email, "test@example.com");
  assert.equal("passwordHash" in serialized, false);
});

test("registration normalizes email, hashes at cost 12, and returns only safe user fields", async () => {
  const harness = await createHarness();
  try {
    const response = await fetch(`${harness.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "  Cloud Operator ",
        email: " OPERATOR@example.com ",
        password: "correct horse battery staple",
      }),
    });
    const body = await response.json();
    const savedUser = [...harness.UserModel.users.values()][0];
    const claims = jwt.verify(body.data.token, TEST_SECRET, {
      algorithms: ["HS256"],
      issuer: jwtIssuer,
      audience: jwtAudience,
    });

    assert.equal(response.status, 201);
    assert.equal(body.status, "ok");
    assert.equal(body.data.user.name, "Cloud Operator");
    assert.equal(body.data.user.email, "operator@example.com");
    assert.equal(body.data.user.id, savedUser._id);
    assert.equal("passwordHash" in body.data.user, false);
    assert.equal("password" in body.data.user, false);
    assert.equal(bcrypt.getRounds(savedUser.passwordHash), 12);
    assert.equal(await bcrypt.compare("correct horse battery staple", savedUser.passwordHash), true);
    assert.equal(claims.sub, savedUser._id);
    assert.equal(claims.iss, jwtIssuer);
    assert.equal(claims.aud, jwtAudience);
    assert.equal(claims.exp - claims.iat, 3600);
  } finally {
    await harness.close();
  }
});

test("registration rejects invalid fields and passwords exceeding bcrypt's UTF-8 byte limit", async () => {
  const harness = await createHarness();
  try {
    for (const payload of [
      { name: "", email: "person@example.com", password: "long-enough-password" },
      { name: "Person", email: "invalid", password: "long-enough-password" },
      { name: "Person", email: "person@example.com", password: "short" },
      { name: "Person", email: "person@example.com", password: "é".repeat(37) },
      { name: "Person", email: "person@example.com", password: "a".repeat(73) },
    ]) {
      const response = await fetch(`${harness.baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();

      assert.equal(response.status, 400);
      assert.equal(body.error, "INVALID_INPUT");
    }

    assert.equal(harness.UserModel.users.size, 0);
  } finally {
    await harness.close();
  }
});

test("registration accepts the bcrypt 72-byte password boundary", async () => {
  const harness = await createHarness();
  try {
    const response = await fetch(`${harness.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Person",
        email: "boundary@example.com",
        password: "a".repeat(72),
      }),
    });

    assert.equal(response.status, 201);
  } finally {
    await harness.close();
  }
});

test("duplicate registration returns a safe conflict response", async () => {
  const harness = await createHarness();
  try {
    const payload = {
      name: "Person",
      email: "person@example.com",
      password: "long-enough-password",
    };

    const first = await fetch(`${harness.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const duplicate = await fetch(`${harness.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...payload, email: " PERSON@example.com " }),
    });
    const body = await duplicate.json();

    assert.equal(first.status, 201);
    assert.equal(duplicate.status, 409);
    assert.deepEqual(body, {
      error: "EMAIL_ALREADY_REGISTERED",
      message: "An account with this email already exists",
    });
  } finally {
    await harness.close();
  }
});

test("login returns the same generic error for unknown emails and incorrect passwords", async () => {
  const harness = await createHarness();
  try {
    await fetch(`${harness.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Person",
        email: "person@example.com",
        password: "long-enough-password",
      }),
    });

    async function login(email, password) {
      const response = await fetch(`${harness.baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      return { status: response.status, body: await response.json() };
    }

    const wrongPassword = await login("person@example.com", "wrong-password");
    const unknownEmail = await login("missing@example.com", "wrong-password");
    const successful = await login(" PERSON@example.com ", "long-enough-password");

    assert.deepEqual(wrongPassword, unknownEmail);
    assert.equal(wrongPassword.status, 401);
    assert.equal(successful.status, 200);
    assert.equal(successful.body.data.user.email, "person@example.com");
    assert.equal("passwordHash" in successful.body.data.user, false);
  } finally {
    await harness.close();
  }
});

test("login performs a cost-12 bcrypt comparison when the email is unknown", async () => {
  const harness = await createHarness();
  const originalCompare = bcrypt.compare;
  const comparedHashes = [];
  bcrypt.compare = async (password, hash) => {
    comparedHashes.push(hash);
    return originalCompare(password, hash);
  };

  try {
    const response = await fetch(`${harness.baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "unknown@example.com",
        password: "long-enough-password",
      }),
    });
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.error, "INVALID_CREDENTIALS");
    assert.equal(comparedHashes.length, 1);
    assert.equal(bcrypt.getRounds(comparedHashes[0]), 12);
  } finally {
    bcrypt.compare = originalCompare;
    await harness.close();
  }
});

test("current-user endpoint rejects missing, expired, wrong-algorithm, and invalid-claim tokens", async () => {
  const harness = await createHarness();
  try {
    const registered = await fetch(`${harness.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Person",
        email: "person@example.com",
        password: "long-enough-password",
      }),
    });
    const registration = await registered.json();

    const validResponse = await fetch(`${harness.baseUrl}/api/auth/me`, {
      headers: { authorization: `Bearer  ${registration.data.token}` },
    });
    const validBody = await validResponse.json();
    assert.equal(validResponse.status, 200);
    assert.equal(validBody.data.user.email, "person@example.com");
    assert.equal("passwordHash" in validBody.data.user, false);

    const tokens = [
      jwt.sign({}, TEST_SECRET, {
        algorithm: "HS256",
        subject: registration.data.user.id,
        issuer: jwtIssuer,
        audience: jwtAudience,
        expiresIn: -1,
      }),
      jwt.sign({}, TEST_SECRET, {
        algorithm: "HS512",
        subject: registration.data.user.id,
        issuer: jwtIssuer,
        audience: jwtAudience,
        expiresIn: "1h",
      }),
      jwt.sign({}, TEST_SECRET, {
        algorithm: "HS256",
        subject: registration.data.user.id,
        issuer: "wrong-issuer",
        audience: jwtAudience,
        expiresIn: "1h",
      }),
      jwt.sign({}, TEST_SECRET, {
        algorithm: "HS256",
        subject: registration.data.user.id,
        issuer: jwtIssuer,
        audience: "wrong-audience",
        expiresIn: "1h",
      }),
      jwt.sign({}, TEST_SECRET, {
        algorithm: "HS256",
        subject: registration.data.user.id,
        issuer: jwtIssuer,
        audience: jwtAudience,
      }),
    ];

    for (const token of tokens) {
      const response = await fetch(`${harness.baseUrl}/api/auth/me`, {
        headers: { authorization: `Bearer ${token}` },
      });
      const body = await response.json();

      assert.equal(response.status, 401);
      assert.equal(body.error, "UNAUTHORIZED");
    }

    const missingHeader = await fetch(`${harness.baseUrl}/api/auth/me`);
    assert.equal(missingHeader.status, 401);
  } finally {
    await harness.close();
  }
});
