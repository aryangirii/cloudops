import { apiRequest } from "./api";

function queryString(params) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  }
  const value = query.toString();
  return value ? `?${value}` : "";
}

export async function getStats() {
  const response = await apiRequest("/incidents/stats");
  return response.data;
}

export async function listIncidents(params = {}) {
  const response = await apiRequest(`/incidents/${queryString(params)}`);
  return response.data;
}

export async function getIncident(incidentId) {
  const response = await apiRequest(`/incidents/${encodeURIComponent(incidentId)}`);
  return response.data.incident;
}

export async function createIncident(fields) {
  const response = await apiRequest("/incidents/", {
    method: "POST",
    body: JSON.stringify(fields),
  });
  return response.data.incident;
}

export async function updateIncident(incidentId, fields) {
  const response = await apiRequest(`/incidents/${encodeURIComponent(incidentId)}`, {
    method: "PATCH",
    body: JSON.stringify(fields),
  });
  return response.data.incident;
}

export async function deleteIncident(incidentId) {
  const response = await apiRequest(`/incidents/${encodeURIComponent(incidentId)}`, {
    method: "DELETE",
  });
  return response.data.deleted;
}
