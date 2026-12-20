const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000/api")
  .replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest(path, options = {}) {
  const { auth = true, ...requestOptions } = options;
  const headers = new Headers(requestOptions.headers || {});
  const token = auth ? window.sessionStorage.getItem("cloudops.accessToken") : null;

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (requestOptions.body && !(requestOptions.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...requestOptions,
      headers,
    });
  } catch {
    throw new ApiError("Unable to reach the CloudOps API. Check your connection and try again.", 0);
  }

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    if (response.ok) {
      return null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && token && auth) {
      window.dispatchEvent(new Event("cloudops:unauthorized"));
    }
    throw new ApiError(
      payload.message || "The request could not be completed.",
      response.status,
      payload.error,
    );
  }

  return payload;
}
