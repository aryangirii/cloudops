const mongoose = require("mongoose");
const { mongoUri } = require("./env");

const CONNECTION_CACHE_KEY = Symbol.for("cloudops.mongooseConnection");
const connectionCache = globalThis[CONNECTION_CACHE_KEY] || {
  promise: null,
};
globalThis[CONNECTION_CACHE_KEY] = connectionCache;

function createDatabaseConnector({ mongooseClient, uri, cache }) {
  return async function connectDatabase() {
    if (!uri) {
      throw new Error("MONGO_URI is not configured");
    }

    if (mongooseClient.connection.readyState === 1) {
      return mongooseClient.connection;
    }

    if (mongooseClient.connection.readyState === 2) {
      return cache.promise || mongooseClient.connection.asPromise();
    }

    cache.promise = null;
    const pendingConnection = mongooseClient.connect(uri, { maxPoolSize: 10 })
      .then(() => mongooseClient.connection)
      .catch((error) => {
        if (cache.promise === pendingConnection) {
          cache.promise = null;
        }
        throw error;
      });
    cache.promise = pendingConnection;

    return pendingConnection;
  };
}

module.exports = createDatabaseConnector({
  mongooseClient: mongoose,
  uri: mongoUri,
  cache: connectionCache,
});
module.exports.createDatabaseConnector = createDatabaseConnector;
