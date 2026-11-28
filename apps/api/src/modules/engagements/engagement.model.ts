import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type EngagementType =
  | "Office Leasing"
  | "Lease Renewal"
  | "Relocation"
  | "Sublease";

export type EngagementStatus =
  | "Draft"
  | "Active"
  | "On Hold"
  | "Completed"
  | "Cancelled";

export interface IEngagement {
  title: string;
  client: Types.ObjectId;
  engagementType: EngagementType;
  assignedConsultant?: string | null;
  startDate: Date;
  targetDate?: Date;
  status: EngagementStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const engagementSchema = new Schema<IEngagement>(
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
    engagementType: {
      type: String,
      enum: [
        "Office Leasing",
        "Lease Renewal",
        "Relocation",
        "Sublease",
      ],
      required: true,
    },
    assignedConsultant: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
      index: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    targetDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: [
        "Draft",
        "Active",
        "On Hold",
        "Completed",
        "Cancelled",
      ],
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

engagementSchema.index({ client: 1, createdAt: -1 });

engagementSchema.plugin(workspaceScopedPlugin);
const Engagement =
  models.Engagement ||
  model<IEngagement>("Engagement", engagementSchema);

export default Engagement;
