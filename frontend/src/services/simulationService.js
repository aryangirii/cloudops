import { apiRequest } from "./api";

export async function runSimulation(scenario, { signal } = {}) {
  const response = await apiRequest("/simulations/run", {
    method: "POST",
    body: JSON.stringify({ scenario }),
    signal,
  });
  return response.data.simulation;
}
