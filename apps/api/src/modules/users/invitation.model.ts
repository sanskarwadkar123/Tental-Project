
import { Schema, model, models, Types } from "mongoose";

export interface IInvitation {
  email: string;
  client: Types.ObjectId;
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
      required: true,
      index: true,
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

const Invitation =
  models.Invitation ||
  model<IInvitation>("Invitation", invitationSchema);

export default Invitation;
