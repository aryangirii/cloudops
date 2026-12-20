const express = require("express");
const createAuthenticate = require("../middleware/authenticate");
const createSimulationController = require("../controllers/simulation.controller");

function createSimulationRouter(config = {}) {
  const router = express.Router();
  const controller = createSimulationController(config);

  router.use(createAuthenticate(config));
  router.post("/run", controller.runSimulation);

  return router;
}

module.exports = createSimulationRouter;
