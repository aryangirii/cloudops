const cors = require("cors");
const express = require("express");
const { clientOrigin } = require("./config/env");
const createAuthRouter = require("./routes/auth.routes");
const createIncidentRouter = require("./routes/incident.routes");
const createSimulationRouter = require("./routes/simulation.routes");
const healthRoutes = require("./routes/health.routes");
const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");

const app = express();

app.use(cors({ origin: clientOrigin }));
app.use(express.json());
app.use("/api", healthRoutes);
app.use("/api/auth", createAuthRouter());
app.use("/api/incidents", createIncidentRouter());
app.use("/api/simulations", createSimulationRouter());
app.use(notFound);
app.use(errorHandler);

module.exports = app;
