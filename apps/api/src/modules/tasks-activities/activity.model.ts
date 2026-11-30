import { Schema, model, models } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type ActivityType =
  | "Call"
  | "Meeting"
  | "Email"
  | "Note"
  | "Site Visit"
  | "Task Update"
  | "Other";

export type ActivityRelatedTo =
  | "Client"
  | "Engagement"
  | "Property"
  | "Lease";

export interface IActivity {
  type: ActivityType;
  subject: string;
  description?: string;
  activityDate: Date;
  performedBy: string;
  relatedTo?: ActivityRelatedTo;
  relatedId?: Schema.Types.ObjectId;
  task?: Schema.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const activitySchema = new Schema<IActivity>(
  {
    type: {
      type: String,
      enum: [
        "Call",
        "Meeting",
        "Email",
        "Note",
        "Site Visit",
        "Task Update",
        "Other",
      ],
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 3000,
    },
    activityDate: {
      type: Date,
      required: true,
      index: true,
    },
    performedBy: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    relatedTo: {
      type: String,
      enum: ["Client", "Engagement", "Property", "Lease"],
    },
    relatedId: {
      type: Schema.Types.ObjectId,
    },
    task: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

activitySchema.index({ workspaceId: 1, activityDate: -1 });
activitySchema.index({ workspaceId: 1, relatedTo: 1, relatedId: 1 });
activitySchema.index({ workspaceId: 1, task: 1 });

activitySchema.plugin(workspaceScopedPlugin);
const Activity =
  models.Activity || model<IActivity>("Activity", activitySchema);

export default Activity;
