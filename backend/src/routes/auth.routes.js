const express = require("express");
const createAuthController = require("../controllers/auth.controller");
const createAuthenticate = require("../middleware/authenticate");

function createAuthRouter(config = {}) {
  const router = express.Router();
  const controller = createAuthController(config);
  const authenticate = createAuthenticate(config);

  router.post("/register", controller.register);
  router.post("/login", controller.login);
  router.get("/me", authenticate, controller.getCurrentUser);

  return router;
}

module.exports = createAuthRouter;
