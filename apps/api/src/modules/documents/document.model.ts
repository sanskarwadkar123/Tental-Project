import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type DocumentCategory =
  | "Agreement"
  | "Lease"
  | "Proposal"
  | "KYC"
  | "Financial"
  | "Property"
  | "Legal"
  | "Other";

export type DocumentRelatedTo =
  | "Client"
  | "Engagement"
  | "Property"
  | "Lease";

export interface IDocument {
  title: string;
  category: DocumentCategory;
  originalName: string;
  storedName: string;
  mimeType: string;
  size: number;
  storageId?: string;
  storagePath?: string;
  relatedTo?: DocumentRelatedTo;
  relatedId?: Types.ObjectId;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const documentSchema = new Schema<IDocument>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    category: {
      type: String,
      enum: [
        "Agreement",
        "Lease",
        "Proposal",
        "KYC",
        "Financial",
        "Property",
        "Legal",
        "Other",
      ],
      required: true,
    },
    originalName: {
      type: String,
      required: true,
      maxlength: 255,
    },
    storedName: {
      type: String,
      required: true,
      unique: true,
    },
    mimeType: {
      type: String,
      required: true,
      maxlength: 100,
    },
    size: {
      type: Number,
      required: true,
      min: 1,
    },
    storagePath: {
      type: String,
      required: false,
      select: false,
    },
    storageId: {
      type: String,
      required: false,
      select: false,
    },
    relatedTo: {
      type: String,
      enum: ["Client", "Engagement", "Property", "Lease"],
    },
    relatedId: {
      type: Schema.Types.ObjectId,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

documentSchema.index({ workspaceId: 1, category: 1 });
documentSchema.index({ workspaceId: 1, relatedTo: 1, relatedId: 1 });
documentSchema.index({ workspaceId: 1, createdAt: -1 });

documentSchema.plugin(workspaceScopedPlugin);
const DocumentModel =
  models.Document || model<IDocument>("Document", documentSchema);

export default DocumentModel;
