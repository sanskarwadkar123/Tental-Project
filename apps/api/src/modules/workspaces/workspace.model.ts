import { Schema, model, models, Types } from "mongoose";

export type WorkspaceStatus = "PendingVerification" | "Active" | "Suspended";

export interface IWorkspace {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  ownerId?: Types.ObjectId;
  status: WorkspaceStatus;
  createdAt: Date;
  updatedAt: Date;
}

const workspaceSchema = new Schema<IWorkspace>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 80 },
    ownerId: { type: Schema.Types.ObjectId, ref: "User" },
    status: {
      type: String,
      enum: ["PendingVerification", "Active", "Suspended"],
      default: "PendingVerification",
      required: true,
    },
  },
  { timestamps: true, versionKey: false }
);

workspaceSchema.index({ slug: 1 }, { unique: true });

const Workspace = models.Workspace || model<IWorkspace>("Workspace", workspaceSchema);

export default Workspace;
