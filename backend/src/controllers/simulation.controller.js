const HttpError = require("../errors/HttpError");
const { validateSimulationInput } = require("../validators/simulation.validators");
const { createSimulationService } = require("../services/simulation.service");

function createSimulationController(config = {}) {
  const service = config.simulationService || createSimulationService(config);

  async function runSimulation(req, res) {
    const result = validateSimulationInput(req.body);
    if (result.error) {
      throw new HttpError(400, "INVALID_INPUT", result.error);
    }

    const simulation = await service.runSimulation(result.data.scenario, req.auth.userId);
    return res.status(200).json({
      status: "ok",
      data: { simulation },
    });
  }

  return { runSimulation };
}

module.exports = createSimulationController;
