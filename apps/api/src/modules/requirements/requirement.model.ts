import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type RequirementStatus =
  | "Draft"
  | "Active"
  | "On Hold"
  | "Fulfilled"
  | "Cancelled";

export type PropertyType =
  | "Office"
  | "Retail"
  | "Industrial"
  | "Coworking"
  | "Other";

export interface IRequirement {
  title: string;
  client: Types.ObjectId;
  engagement: Types.ObjectId;
  propertyType: PropertyType;
  preferredLocation: string;
  minimumArea: number;
  maximumArea: number;
  minimumBudget: number;
  maximumBudget: number;
  employeeCount: number;
  moveInDate?: Date;
  status: RequirementStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const requirementSchema = new Schema<IRequirement>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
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
    propertyType: {
      type: String,
      enum: ["Office", "Retail", "Industrial", "Coworking", "Other"],
      required: true,
    },
    preferredLocation: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    minimumArea: {
      type: Number,
      required: true,
      min: 1,
    },
    maximumArea: {
      type: Number,
      required: true,
      min: 1,
    },
    minimumBudget: {
      type: Number,
      required: true,
      min: 0,
    },
    maximumBudget: {
      type: Number,
      required: true,
      min: 0,
    },
    employeeCount: {
      type: Number,
      required: true,
      min: 1,
    },
    moveInDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ["Draft", "Active", "On Hold", "Fulfilled", "Cancelled"],
      default: "Draft",
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

requirementSchema.index({ workspaceId: 1, client: 1, engagement: 1 });
requirementSchema.index({ workspaceId: 1, status: 1 });

requirementSchema.plugin(workspaceScopedPlugin);
const Requirement =
  models.Requirement ||
  model<IRequirement>("Requirement", requirementSchema);

export default Requirement;
