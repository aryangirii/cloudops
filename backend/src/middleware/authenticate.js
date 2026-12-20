const jwt = require("jsonwebtoken");
const HttpError = require("../errors/HttpError");
const { jwtAudience, jwtIssuer, jwtSecret } = require("../config/env");

function createAuthenticate(config = {}) {
  const secret = config.jwtSecret === undefined ? jwtSecret : config.jwtSecret;
  const issuer = config.jwtIssuer || jwtIssuer;
  const audience = config.jwtAudience || jwtAudience;

  return function authenticate(req, _res, next) {
    const authorization = req.get("authorization");
    const match = typeof authorization === "string"
      ? /^Bearer +([^\s]+)$/i.exec(authorization)
      : null;

    if (!match) {
      return next(new HttpError(401, "UNAUTHORIZED", "A valid bearer token is required"));
    }

    if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 32) {
      return next(new HttpError(500, "AUTH_CONFIGURATION_ERROR", "Authentication is not configured"));
    }

    let payload;
    try {
      payload = jwt.verify(match[1], secret, {
        algorithms: ["HS256"],
        issuer,
        audience,
      });
    } catch {
      return next(new HttpError(401, "UNAUTHORIZED", "The bearer token is invalid or expired"));
    }

    const now = Math.floor(Date.now() / 1000);
    if (
      typeof payload !== "object"
      || payload === null
      || typeof payload.sub !== "string"
      || !payload.sub
      || !Number.isFinite(payload.exp)
      || payload.exp <= now
    ) {
      return next(new HttpError(401, "UNAUTHORIZED", "The bearer token is invalid or expired"));
    }

    req.auth = { userId: payload.sub };
    return next();
  };
}

module.exports = createAuthenticate;
