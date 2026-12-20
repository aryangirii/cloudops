const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createDatabaseConnector } = require("../src/config/db");

function fakeMongooseClient() {
  return {
    connection: {
      readyState: 0,
      asPromise() {
        return Promise.resolve(this);
      },
    },
    calls: [],
    connect(uri, options) {
      this.calls.push({ uri, options });
      this.connection.readyState = 2;
      return Promise.resolve().then(() => {
        this.connection.readyState = 1;
        return this;
      });
    },
  };
}

test("database connector shares concurrent connections and reuses a connected client", async () => {
  const mongooseClient = fakeMongooseClient();
  const connectDatabase = createDatabaseConnector({
    mongooseClient,
    uri: "mongodb://test.invalid/cloudops",
    cache: { promise: null },
  });

  const [first, second] = await Promise.all([connectDatabase(), connectDatabase()]);
  assert.equal(first, mongooseClient.connection);
  assert.equal(second, mongooseClient.connection);
  assert.equal(mongooseClient.calls.length, 1);
  assert.deepEqual(mongooseClient.calls[0].options, { maxPoolSize: 10 });

  const reused = await connectDatabase();
  assert.equal(reused, mongooseClient.connection);
  assert.equal(mongooseClient.calls.length, 1);
});

test("database connector retries after a disconnected or rejected connection", async () => {
  const mongooseClient = fakeMongooseClient();
  const cache = { promise: null };
  const connectDatabase = createDatabaseConnector({
    mongooseClient,
    uri: "mongodb://test.invalid/cloudops",
    cache,
  });

  await connectDatabase();
  mongooseClient.connection.readyState = 0;
  await connectDatabase();
  assert.equal(mongooseClient.calls.length, 2);

  mongooseClient.connection.readyState = 0;
  mongooseClient.connect = function rejectOnce() {
    this.calls.push({ failed: true });
    return Promise.reject(new Error("simulated connection failure"));
  };
  await assert.rejects(connectDatabase(), /simulated connection failure/);
  assert.equal(cache.promise, null);

  mongooseClient.connect = function reconnect() {
    this.calls.push({ retried: true });
    this.connection.readyState = 2;
    return Promise.resolve().then(() => {
      this.connection.readyState = 1;
      return this;
    });
  };
  await connectDatabase();
  assert.equal(mongooseClient.connection.readyState, 1);
});

test("database connector rejects when MONGO_URI is not configured", async () => {
  const connectDatabase = createDatabaseConnector({
    mongooseClient: fakeMongooseClient(),
    uri: undefined,
    cache: { promise: null },
  });
  await assert.rejects(connectDatabase(), /MONGO_URI is not configured/);
});
