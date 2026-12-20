export function getTokenExpiry(token) {
  try {
    const segments = token.split(".");
    if (segments.length !== 3) {
      return null;
    }

    const payload = segments[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(segments[1].length / 4) * 4, "=");
    const binaryPayload = globalThis.atob(payload);
    const bytes = Uint8Array.from(binaryPayload, (character) => character.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes));
    if (!Number.isFinite(claims.exp) || claims.exp <= 0) {
      return null;
    }
    return claims.exp * 1000;
  } catch {
    return null;
  }
}

export function isTokenExpired(token, now = Date.now()) {
  const expiresAt = getTokenExpiry(token);
  return expiresAt === null || expiresAt <= now;
}
