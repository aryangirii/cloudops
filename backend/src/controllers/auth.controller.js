const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const HttpError = require("../errors/HttpError");
const { jwtAudience, jwtIssuer, jwtSecret } = require("../config/env");
const {
  validateLoginInput,
  validateRegisterInput,
} = require("../validators/auth.validators");

const BCRYPT_COST = 12;
let dummyPasswordHash;

function getJwtSecret(secret) {
  if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 32) {
    throw new HttpError(500, "AUTH_CONFIGURATION_ERROR", "Authentication is not configured");
  }

  return secret;
}

function serializeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function getDummyPasswordHash() {
  if (!dummyPasswordHash) {
    dummyPasswordHash = bcrypt.hash(
      crypto.randomBytes(32).toString("hex"),
      BCRYPT_COST,
    );
  }

  return dummyPasswordHash;
}

function createAuthController(config = {}) {
  const UserModel = config.UserModel || User;
  const secret = config.jwtSecret === undefined ? jwtSecret : config.jwtSecret;
  const issuer = config.jwtIssuer || jwtIssuer;
  const audience = config.jwtAudience || jwtAudience;

  function createToken(user, signingSecret) {
    return jwt.sign({}, signingSecret, {
      algorithm: "HS256",
      subject: String(user._id),
      issuer,
      audience,
      expiresIn: "1h",
    });
  }

  async function register(req, res) {
    const signingSecret = getJwtSecret(secret);
    const result = validateRegisterInput(req.body);
    if (result.error) {
      throw new HttpError(400, "INVALID_INPUT", result.error);
    }

    let user;
    try {
      const passwordHash = await bcrypt.hash(result.data.password, BCRYPT_COST);
      user = await UserModel.create({
        name: result.data.name,
        email: result.data.email,
        passwordHash,
      });
    } catch (error) {
      if (error && error.code === 11000) {
        throw new HttpError(409, "EMAIL_ALREADY_REGISTERED", "An account with this email already exists");
      }
      throw error;
    }

    return res.status(201).json({
      status: "ok",
      data: {
        user: serializeUser(user),
        token: createToken(user, signingSecret),
      },
    });
  }

  async function login(req, res) {
    const signingSecret = getJwtSecret(secret);
    const result = validateLoginInput(req.body);
    if (result.error) {
      throw new HttpError(400, "INVALID_INPUT", result.error);
    }

    const user = await UserModel.findOne({ email: result.data.email }).select("+passwordHash");
    const passwordHash = user && typeof user.passwordHash === "string"
      ? user.passwordHash
      : await getDummyPasswordHash();
    const passwordMatches = await bcrypt.compare(result.data.password, passwordHash);

    if (!passwordMatches) {
      throw new HttpError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
    }

    return res.status(200).json({
      status: "ok",
      data: {
        user: serializeUser(user),
        token: createToken(user, signingSecret),
      },
    });
  }

  async function getCurrentUser(req, res) {
    const user = await UserModel.findById(req.auth.userId);
    if (!user) {
      throw new HttpError(401, "UNAUTHORIZED", "The bearer token is invalid or expired");
    }

    return res.status(200).json({
      status: "ok",
      data: { user: serializeUser(user) },
    });
  }

  return { getCurrentUser, login, register };
}

module.exports = createAuthController;
