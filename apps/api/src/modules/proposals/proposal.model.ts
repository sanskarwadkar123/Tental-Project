import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type ProposalStatus =
  | "Draft"
  | "Sent"
  | "Under Review"
  | "Accepted"
  | "Rejected"
  | "Expired";

export interface IProposal {
  title: string;
  proposalNumber: string;
  client: Types.ObjectId;
  engagement: Types.ObjectId;
  requirement: Types.ObjectId;
  property: Types.ObjectId;
  monthlyRent: number;
  securityDeposit: number;
  maintenanceCharges: number;
  leaseDurationMonths: number;
  lockInPeriodMonths: number;
  rentFreePeriodMonths: number;
  rentEscalationPercentage: number;
  brokerageFee: number;
  validUntil: Date;
  status: ProposalStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const proposalSchema = new Schema<IProposal>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    proposalNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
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
    requirement: {
      type: Schema.Types.ObjectId,
      ref: "Requirement",
      required: true,
      index: true,
    },
    property: {
      type: Schema.Types.ObjectId,
      ref: "Property",
      required: true,
      index: true,
    },
    monthlyRent: {
      type: Number,
      required: true,
      min: 0,
    },
    securityDeposit: {
      type: Number,
      required: true,
      min: 0,
    },
    maintenanceCharges: {
      type: Number,
      default: 0,
      min: 0,
    },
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
    brokerageFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    validUntil: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: [
        "Draft",
        "Sent",
        "Under Review",
        "Accepted",
        "Rejected",
        "Expired",
      ],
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

proposalSchema.index({ workspaceId: 1, proposalNumber: 1 }, { unique: true });
proposalSchema.index({ workspaceId: 1, client: 1, createdAt: -1 });
proposalSchema.index({ workspaceId: 1, engagement: 1, status: 1 });

proposalSchema.plugin(workspaceScopedPlugin);
const Proposal =
  models.Proposal || model<IProposal>("Proposal", proposalSchema);

export default Proposal;
