const mongoose = require("mongoose");
const Incident = require("../models/Incident");
const HttpError = require("../errors/HttpError");
const {
  SEVERITIES,
  STATUSES,
  validateCreateIncident,
  validateIncidentId,
  validateIncidentQuery,
  validateUpdateIncident,
} = require("../validators/incident.validators");

function throwInvalid(result) {
  if (result.error) {
    throw new HttpError(400, "INVALID_INPUT", result.error);
  }
  return result.data;
}

function getOwnerId(userId) {
  if (typeof userId !== "string" || !/^[a-f\d]{24}$/i.test(userId)) {
    throw new HttpError(401, "UNAUTHORIZED", "A valid user identity is required");
  }
  return new mongoose.Types.ObjectId(userId);
}

function parseIncidentId(value) {
  const { data, error } = validateIncidentId(value);
  if (error) {
    throw new HttpError(400, "INVALID_INPUT", error);
  }
  return new mongoose.Types.ObjectId(data);
}

function serializeIncident(incident) {
  return {
    id: String(incident._id),
    title: incident.title,
    description: incident.description,
    service: incident.service,
    severity: incident.severity,
    status: incident.status,
    source: incident.source || "manual",
    createdBy: String(incident.createdBy),
    createdAt: incident.createdAt,
    updatedAt: incident.updatedAt,
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function zeroFilledCounts(groups, values) {
  const counts = Object.fromEntries(values.map((value) => [value, 0]));
  for (const group of groups || []) {
    if (Object.hasOwn(counts, group._id) && Number.isInteger(group.count)) {
      counts[group._id] = group.count;
    }
  }
  return counts;
}

function createIncidentController(config = {}) {
  const IncidentModel = config.IncidentModel || Incident;

  async function createIncident(req, res) {
    const data = throwInvalid(validateCreateIncident(req.body));
    const incident = await IncidentModel.create({
      ...data,
      createdBy: getOwnerId(req.auth.userId),
    });

    return res.status(201).json({
      status: "ok",
      data: { incident: serializeIncident(incident) },
    });
  }

  async function listIncidents(req, res) {
    const query = throwInvalid(validateIncidentQuery(req.query));
    const filter = {
      createdBy: getOwnerId(req.auth.userId),
      ...query.filters,
    };

    if (query.search) {
      const search = new RegExp(escapeRegex(query.search), "i");
      filter.$or = [
        { title: search },
        { description: search },
        { service: search },
      ];
    }

    const incidents = await IncidentModel.find(filter)
      .sort({ [query.sort.field]: query.sort.direction, _id: query.sort.direction })
      .skip(query.pagination.offset)
      .limit(query.pagination.limit)
      .lean();

    return res.status(200).json({
      status: "ok",
      data: {
        incidents: incidents.map(serializeIncident),
        pagination: query.pagination,
      },
    });
  }

  async function getIncident(req, res) {
    const incident = await IncidentModel.findOne({
      _id: parseIncidentId(req.params.incidentId),
      createdBy: getOwnerId(req.auth.userId),
    }).lean();

    if (!incident) {
      throw new HttpError(404, "INCIDENT_NOT_FOUND", "Incident was not found");
    }

    return res.status(200).json({
      status: "ok",
      data: { incident: serializeIncident(incident) },
    });
  }

  async function updateIncident(req, res) {
    const data = throwInvalid(validateUpdateIncident(req.body));
    const incident = await IncidentModel.findOneAndUpdate(
      {
        _id: parseIncidentId(req.params.incidentId),
        createdBy: getOwnerId(req.auth.userId),
      },
      { $set: data },
      { new: true, runValidators: true },
    ).lean();

    if (!incident) {
      throw new HttpError(404, "INCIDENT_NOT_FOUND", "Incident was not found");
    }

    return res.status(200).json({
      status: "ok",
      data: { incident: serializeIncident(incident) },
    });
  }

  async function deleteIncident(req, res) {
    const incident = await IncidentModel.findOneAndDelete({
      _id: parseIncidentId(req.params.incidentId),
      createdBy: getOwnerId(req.auth.userId),
    }).lean();

    if (!incident) {
      throw new HttpError(404, "INCIDENT_NOT_FOUND", "Incident was not found");
    }

    return res.status(200).json({
      status: "ok",
      data: { deleted: true },
    });
  }

  async function getStats(req, res) {
    const [stats] = await IncidentModel.aggregate([
      { $match: { createdBy: getOwnerId(req.auth.userId) } },
      {
        $facet: {
          total: [{ $count: "count" }],
          byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
          bySeverity: [{ $group: { _id: "$severity", count: { $sum: 1 } } }],
        },
      },
    ]);

    return res.status(200).json({
      status: "ok",
      data: {
        total: stats && stats.total[0] ? stats.total[0].count : 0,
        byStatus: zeroFilledCounts(stats && stats.byStatus, STATUSES),
        bySeverity: zeroFilledCounts(stats && stats.bySeverity, SEVERITIES),
      },
    });
  }

  return {
    createIncident,
    deleteIncident,
    getIncident,
    getStats,
    listIncidents,
    updateIncident,
  };
}

module.exports = createIncidentController;
