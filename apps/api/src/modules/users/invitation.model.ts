
import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";
import type { UserRole } from "./user.model";

export interface IInvitation {
  workspaceId: Types.ObjectId;
  email: string;
  role: UserRole;
  client?: Types.ObjectId;
  invitedBy: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  acceptedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const invitationSchema = new Schema<IInvitation>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    client: {
      type: Schema.Types.ObjectId,
      ref: "Client",
      required: function(this: IInvitation) { return (this.role ?? "Tenant") === "Tenant"; },
      index: true,
    },
    role: {
      type: String,
      enum: ["Super Admin", "Admin", "Manager", "Consultant", "Analyst", "Landlord", "Tenant"],
      default: "Tenant",
      required: true,
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

invitationSchema.index({ email: 1, acceptedAt: 1 });

invitationSchema.plugin(workspaceScopedPlugin);
const Invitation =
  models.Invitation ||
  model<IInvitation>("Invitation", invitationSchema);

export default Invitation;
