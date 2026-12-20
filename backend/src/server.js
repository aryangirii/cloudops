require("dotenv").config();

const app = require("./app");
const { port } = require("./config/env");
const connectDatabase = require("./config/db");

async function startServer() {
  try {
    await connectDatabase();
    app.listen(port, () => {
      console.log(`CloudOps API listening on port ${port}`);
    });
  } catch {
    console.error("CloudOps API startup failed; check database configuration and connectivity.");
    process.exitCode = 1;
  }
}

startServer();
