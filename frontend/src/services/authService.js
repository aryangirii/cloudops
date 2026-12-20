import { apiRequest } from "./api";

export async function login(credentials) {
  const response = await apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
    auth: false,
  });
  return response.data;
}

export async function register(details) {
  const response = await apiRequest("/auth/register", {
    method: "POST",
    body: JSON.stringify(details),
    auth: false,
  });
  return response.data;
}

export async function getCurrentUser() {
  const response = await apiRequest("/auth/me");
  return response.data.user;
}
