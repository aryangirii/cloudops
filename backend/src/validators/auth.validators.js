const MIN_PASSWORD_CHARACTERS = 8;
const MAX_PASSWORD_BYTES = 72;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeEmail(value) {
  if (typeof value !== "string") {
    return null;
  }

  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
}

function validatePassword(password) {
  if (typeof password !== "string") {
    return "Password must be a string";
  }

  if (Array.from(password).length < MIN_PASSWORD_CHARACTERS) {
    return `Password must be at least ${MIN_PASSWORD_CHARACTERS} characters`;
  }

  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return `Password must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`;
  }

  return null;
}

function validateRegisterInput(body) {
  if (!isRecord(body)) {
    return { error: "Request body must be an object" };
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) {
    return { error: "Name must be between 1 and 100 characters" };
  }

  const email = normalizeEmail(body.email);
  if (!email) {
    return { error: "A valid email address is required" };
  }

  const passwordError = validatePassword(body.password);
  if (passwordError) {
    return { error: passwordError };
  }

  return { data: { name, email, password: body.password } };
}

function validateLoginInput(body) {
  if (!isRecord(body)) {
    return { error: "Request body must be an object" };
  }

  const email = normalizeEmail(body.email);
  if (!email) {
    return { error: "A valid email address is required" };
  }

  const passwordError = validatePassword(body.password);
  if (passwordError) {
    return { error: passwordError };
  }

  return { data: { email, password: body.password } };
}

module.exports = {
  validateLoginInput,
  validateRegisterInput,
};
