const app = require("../src/app");
const connectDatabase = require("../src/config/db");

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    return app(req, res);
  }

  try {
    await connectDatabase();
  } catch {
    return res.status(503).json({
      error: "DATABASE_UNAVAILABLE",
      message: "The service is temporarily unavailable",
    });
  }

  return app(req, res);
};
