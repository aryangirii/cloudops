const cors = require("cors");
const express = require("express");
const { clientOrigin } = require("./config/env");
const healthRoutes = require("./routes/health.routes");
const notFound = require("./middleware/notFound");

const app = express();

app.use(cors({ origin: clientOrigin }));
app.use(express.json());
app.use("/api", healthRoutes);
app.use(notFound);

module.exports = app;
