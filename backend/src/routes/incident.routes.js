const express = require("express");
const createAuthenticate = require("../middleware/authenticate");
const createIncidentController = require("../controllers/incident.controller");

function createIncidentRouter(config = {}) {
  const router = express.Router();
  const controller = createIncidentController(config);

  router.use(createAuthenticate(config));
  router.get("/stats", controller.getStats);
  router.post("/", controller.createIncident);
  router.get("/", controller.listIncidents);
  router.get("/:incidentId", controller.getIncident);
  router.patch("/:incidentId", controller.updateIncident);
  router.delete("/:incidentId", controller.deleteIncident);

  return router;
}

module.exports = createIncidentRouter;
