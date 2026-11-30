import { Schema, model, models } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type SiteVisitStatus =
  | "Scheduled"
  | "Completed"
  | "Cancelled";

export interface ISiteVisit {
  property: Schema.Types.ObjectId;
  requirement: Schema.Types.ObjectId;
  client: Schema.Types.ObjectId;
  engagement: Schema.Types.ObjectId;

  assignedConsultant: string;

  visitDate: Date;
  startTime: string;
  durationMinutes: number;

  status: SiteVisitStatus;

  clientFeedback?: string;
  internalNotes?: string;

  createdAt: Date;
  updatedAt: Date;
}

const siteVisitSchema = new Schema<ISiteVisit>(
  {
    property: {
      type: Schema.Types.ObjectId,
      ref: "Property",
      required: true,
      index: true,
    },
    requirement: {
      type: Schema.Types.ObjectId,
      ref: "Requirement",
      required: true,
      index: true,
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

    assignedConsultant: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    visitDate: {
      type: Date,
      required: true,
      index: true,
    },
    startTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 15,
      max: 480,
      default: 60,
    },

    status: {
      type: String,
      enum: ["Scheduled", "Completed", "Cancelled"],
      default: "Scheduled",
      index: true,
    },

    clientFeedback: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    internalNotes: {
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

siteVisitSchema.index({ workspaceId: 1, visitDate: 1, startTime: 1 });
siteVisitSchema.index({ workspaceId: 1, property: 1, visitDate: 1 });

siteVisitSchema.plugin(workspaceScopedPlugin);
const SiteVisit =
  models.SiteVisit || model<ISiteVisit>("SiteVisit", siteVisitSchema);

export default SiteVisit;
