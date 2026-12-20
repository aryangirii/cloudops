const mongoose = require("mongoose");

const incidentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 10000,
    },
    service: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    severity: {
      type: String,
      required: true,
      enum: ["Critical", "High", "Medium", "Low"],
    },
    status: {
      type: String,
      required: true,
      enum: ["Open", "In Progress", "Resolved"],
      default: "Open",
    },
    source: {
      type: String,
      required: true,
      enum: ["manual", "simulated"],
      default: "manual",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
  },
  { timestamps: true },
);

incidentSchema.index({ createdBy: 1, createdAt: -1 });

module.exports = mongoose.models.Incident || mongoose.model("Incident", incidentSchema);
