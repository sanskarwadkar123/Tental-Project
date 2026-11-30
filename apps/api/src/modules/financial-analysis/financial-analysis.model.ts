import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type FinancialAnalysisStatus =
  | "Draft"
  | "Completed"
  | "Archived";

export interface IFinancialAnalysis {
  title: string;
  client: Types.ObjectId;
  engagement: Types.ObjectId;
  requirement: Types.ObjectId;
  properties: Types.ObjectId[];

  leaseDurationMonths: number;
  lockInPeriodMonths: number;
  rentFreePeriodMonths: number;

  rentEscalationPercentage: number;
  escalationFrequencyMonths: number;

  brokerageFee: number;
  additionalOneTimeCharges: number;

  status: FinancialAnalysisStatus;
  notes?: string;

  createdAt: Date;
  updatedAt: Date;
}

const financialAnalysisSchema = new Schema<IFinancialAnalysis>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 150,
    },

    client: {
      type: Schema.Types.ObjectId,
      ref: "Client",
      required: true,
      index: true,
    },

    engagement: {
      type: Schema.Types.ObjectId,
      ref: "Engagement",
      required: true,
      index: true,
    },

    requirement: {
      type: Schema.Types.ObjectId,
      ref: "Requirement",
      required: true,
      index: true,
    },

    properties: [{
      type: Schema.Types.ObjectId,
      ref: "Property",
      required: true,
    }],

    leaseDurationMonths: {
      type: Number,
      required: true,
      min: 1,
      max: 600,
    },

    lockInPeriodMonths: {
      type: Number,
      required: true,
      min: 0,
    },

    rentFreePeriodMonths: {
      type: Number,
      default: 0,
      min: 0,
    },

    rentEscalationPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    escalationFrequencyMonths: {
      type: Number,
      default: 12,
      min: 1,
      max: 600,
    },

    brokerageFee: {
      type: Number,
      default: 0,
      min: 0,
    },

    additionalOneTimeCharges: {
      type: Number,
      default: 0,
      min: 0,
    },

    status: {
      type: String,
      enum: ["Draft", "Completed", "Archived"],
      default: "Draft",
      index: true,
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 3000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

financialAnalysisSchema.index({ workspaceId: 1, client: 1, createdAt: -1 });
financialAnalysisSchema.index({ workspaceId: 1, engagement: 1, status: 1 });

financialAnalysisSchema.plugin(workspaceScopedPlugin);
const FinancialAnalysis =
  models.FinancialAnalysis ||
  model<IFinancialAnalysis>("FinancialAnalysis", financialAnalysisSchema);

export default FinancialAnalysis;
