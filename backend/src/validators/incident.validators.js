const SEVERITIES = ["Critical", "High", "Medium", "Low"];
const STATUSES = ["Open", "In Progress", "Resolved"];
const WRITABLE_FIELDS = ["title", "description", "service", "severity", "status"];
const QUERY_FIELDS = [
  "search",
  "status",
  "severity",
  "service",
  "sortBy",
  "sortOrder",
  "limit",
  "offset",
];
const SORT_FIELDS = ["createdAt", "updatedAt", "title", "service", "severity", "status"];

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function rejectUnknownFields(value, allowedFields) {
  const unknown = Object.keys(value).find((field) => !allowedFields.includes(field));
  return unknown ? `Unsupported field: ${unknown}` : null;
}

function validateString(value, field, maxLength) {
  if (typeof value !== "string") {
    return `${field} must be a string`;
  }

  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    return `${field} must be between 1 and ${maxLength} characters`;
  }

  return { value: normalized };
}

function validateWritableFields(body, { creating = false } = {}) {
  if (!isRecord(body)) {
    return { error: "Request body must be an object" };
  }

  const unknownFieldError = rejectUnknownFields(body, WRITABLE_FIELDS);
  if (unknownFieldError) {
    return { error: unknownFieldError };
  }

  if (!creating && Object.keys(body).length === 0) {
    return { error: "At least one incident field must be provided" };
  }

  const data = {};
  const requiredFields = creating ? ["title", "description", "service", "severity"] : Object.keys(body);

  for (const field of requiredFields) {
    if (!Object.hasOwn(body, field)) {
      return { error: `${field} is required` };
    }

    if (field === "severity" || field === "status") {
      const allowedValues = field === "severity" ? SEVERITIES : STATUSES;
      if (!allowedValues.includes(body[field])) {
        return { error: `${field} must be one of: ${allowedValues.join(", ")}` };
      }
      data[field] = body[field];
      continue;
    }

    const maxLength = field === "title" ? 160 : field === "description" ? 10000 : 100;
    const result = validateString(body[field], field, maxLength);
    if (typeof result === "string") {
      return { error: result };
    }
    data[field] = result.value;
  }

  if (creating && !Object.hasOwn(body, "status")) {
    data.status = "Open";
  } else if (creating && Object.hasOwn(body, "status")) {
    if (!STATUSES.includes(body.status)) {
      return { error: `status must be one of: ${STATUSES.join(", ")}` };
    }
    data.status = body.status;
  }

  return { data };
}

function validateCreateIncident(body) {
  return validateWritableFields(body, { creating: true });
}

function validateUpdateIncident(body) {
  return validateWritableFields(body);
}

function validateIncidentId(value) {
  return typeof value === "string" && /^[a-f\d]{24}$/i.test(value)
    ? { data: value }
    : { error: "Incident id must be a 24-character hexadecimal ObjectId" };
}

function validateIncidentQuery(query) {
  if (!isRecord(query)) {
    return { error: "Query parameters must be scalar values" };
  }

  const unknownFieldError = rejectUnknownFields(query, QUERY_FIELDS);
  if (unknownFieldError) {
    return { error: unknownFieldError };
  }

  const filters = {};
  let search;

  for (const field of ["status", "severity", "service"]) {
    if (!Object.hasOwn(query, field)) {
      continue;
    }

    if (typeof query[field] !== "string") {
      return { error: `${field} must be a single string value` };
    }

    if (field === "status" && !STATUSES.includes(query[field])) {
      return { error: `status must be one of: ${STATUSES.join(", ")}` };
    }
    if (field === "severity" && !SEVERITIES.includes(query[field])) {
      return { error: `severity must be one of: ${SEVERITIES.join(", ")}` };
    }
    if (field === "service" && (!query[field].trim() || query[field].length > 100)) {
      return { error: "service must be between 1 and 100 characters" };
    }

    filters[field] = field === "service" ? query[field].trim() : query[field];
  }

  if (Object.hasOwn(query, "search")) {
    if (typeof query.search !== "string" || query.search.length > 200) {
      return { error: "search must be a string of at most 200 characters" };
    }
    search = query.search.trim();
  }

  const sortBy = query.sortBy === undefined ? "createdAt" : query.sortBy;
  if (typeof sortBy !== "string" || !SORT_FIELDS.includes(sortBy)) {
    return { error: `sortBy must be one of: ${SORT_FIELDS.join(", ")}` };
  }

  const sortOrder = query.sortOrder === undefined ? "desc" : query.sortOrder;
  if (typeof sortOrder !== "string" || !["asc", "desc"].includes(sortOrder)) {
    return { error: "sortOrder must be asc or desc" };
  }

  const limit = query.limit === undefined ? 50 : Number(query.limit);
  if (
    (query.limit !== undefined && (typeof query.limit !== "string" || !/^\d+$/.test(query.limit)))
    || !Number.isSafeInteger(limit)
    || limit < 1
    || limit > 100
  ) {
    return { error: "limit must be an integer between 1 and 100" };
  }

  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (
    (query.offset !== undefined && (typeof query.offset !== "string" || !/^\d+$/.test(query.offset)))
    || !Number.isSafeInteger(offset)
    || offset < 0
    || offset > 10000
  ) {
    return { error: "offset must be an integer between 0 and 10000" };
  }

  return {
    data: {
      filters,
      search,
      sort: { field: sortBy, direction: sortOrder === "asc" ? 1 : -1 },
      pagination: { limit, offset },
    },
  };
}

module.exports = {
  SEVERITIES,
  STATUSES,
  validateCreateIncident,
  validateIncidentId,
  validateIncidentQuery,
  validateUpdateIncident,
};
