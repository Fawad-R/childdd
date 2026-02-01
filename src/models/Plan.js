const mongoose = require("mongoose");

const PlanSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      index: true,
    },

    planName: {
      type: String,
      required: true,
      trim: true,
    },

    planType: {
      type: String,
      enum: ["Full Time", "Part Time", "Half Day", "Custom"],
      default: "Full Time",
    },

    billingCycle: {
      type: String,
      enum: ["Weekly", "Monthly", "Quarterly", "Yearly"],
      default: "Monthly",
    },

    feeAmount: {
      type: Number,
      required: true,
    },

    currency: {
      type: String,
      default: "USD",
    },

    startDate: {
      type: Date,
      default: Date.now,
    },

    description: {
      type: String,
      trim: true,
    },

    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },

    // Used for reporting without heavy aggregation
    enrolledChildrenCount: {
      type: Number,
      default: 0,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

PlanSchema.index({ tenantId: 1, status: 1 });
PlanSchema.index({ tenantId: 1, planName: 1 });

module.exports = mongoose.model("Plan", PlanSchema);