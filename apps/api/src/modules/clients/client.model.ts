import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type ClientStatus = "Active" | "Pending" | "Inactive";
export type ClientType = "Individual" | "Company";

export interface IClient {
  name: string;
  company: string;
  email: string;
  phone: string;
  status: ClientStatus;
  clientType?: ClientType;
  contactPerson?: string;
  industry?: string;
  website?: string;
  address?: string;
  gstNumber?: string;

  // Linked tenant login account
  tenantUser?: Types.ObjectId;

  // Consultant assigned to this client
  assignedConsultant?: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

const clientSchema = new Schema<IClient>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    company: { type: String, required: true, trim: true, maxlength: 150 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    status: {
      type: String,
      enum: ["Active", "Pending", "Inactive"],
      default: "Pending",
    },
    clientType: {
      type: String,
      enum: ["Individual", "Company"],
      default: "Company",
    },
    contactPerson: { type: String, trim: true, maxlength: 100 },
    industry: { type: String, trim: true, maxlength: 100 },
    website: { type: String, trim: true, maxlength: 255 },
    address: { type: String, trim: true, maxlength: 500 },
    gstNumber: { type: String, trim: true, uppercase: true, maxlength: 15 },

    tenantUser: {
      type: Schema.Types.ObjectId,
      ref: "User",
      unique: true,
      sparse: true,
    },

    assignedConsultant: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

clientSchema.index({ workspaceId: 1, email: 1 }, { unique: true });
clientSchema.plugin(workspaceScopedPlugin);
const Client = models.Client || model<IClient>("Client", clientSchema);

export default Client;
