const HttpError = require("../errors/HttpError");

function errorHandler(error, _req, res, _next) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({
      error: error.code,
      message: error.message,
    });
  }

  if (error && error.code === 11000) {
    return res.status(409).json({
      error: "EMAIL_ALREADY_REGISTERED",
      message: "An account with this email already exists",
    });
  }

  if (error && error.name === "ValidationError") {
    return res.status(400).json({
      error: "INVALID_INPUT",
      message: "Request data is invalid",
    });
  }

  if (error && error.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "INVALID_JSON",
      message: "Request body must contain valid JSON",
    });
  }

  return res.status(500).json({
    error: "INTERNAL_SERVER_ERROR",
    message: "An unexpected error occurred",
  });
}

module.exports = errorHandler;
