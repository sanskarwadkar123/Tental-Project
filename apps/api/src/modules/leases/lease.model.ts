import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type LeaseStatus =
  | "Draft"
  | "Pending Signature"
  | "Active"
  | "Expired"
  | "Terminated"
  | "Renewed";

export interface ILeaseTerms {
  monthlyRent: number;
  securityDeposit: number;
  maintenanceCharges: number;
  leaseDurationMonths: number;
  lockInPeriodMonths: number;
  rentFreePeriodMonths: number;
  rentEscalationPercentage: number;
  brokerageFee: number;
}

export interface ILease {
  title: string;
  leaseNumber: string;
  negotiation: Types.ObjectId;
  client: Types.ObjectId;
  engagement: Types.ObjectId;
  proposal: Types.ObjectId;
  property: Types.ObjectId;
  finalTerms: ILeaseTerms;
  startDate: Date;
  endDate: Date;
  possessionDate?: Date;
  lockInEndDate?: Date;
  renewalNoticeDate?: Date;
  status: LeaseStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const leaseTermsSchema = new Schema<ILeaseTerms>(
  {
    monthlyRent: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, required: true, min: 0 },
    maintenanceCharges: { type: Number, default: 0, min: 0 },
    leaseDurationMonths: { type: Number, required: true, min: 1, max: 600 },
    lockInPeriodMonths: { type: Number, required: true, min: 0, max: 600 },
    rentFreePeriodMonths: { type: Number, default: 0, min: 0, max: 600 },
    rentEscalationPercentage: { type: Number, default: 0, min: 0, max: 100 },
    brokerageFee: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const leaseSchema = new Schema<ILease>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    leaseNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    negotiation: {
      type: Schema.Types.ObjectId,
      ref: "Negotiation",
      required: true,
      unique: true,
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
    proposal: {
      type: Schema.Types.ObjectId,
      ref: "Proposal",
      required: true,
    },
    property: {
      type: Schema.Types.ObjectId,
      ref: "Property",
      required: true,
      index: true,
    },
    finalTerms: {
      type: leaseTermsSchema,
      required: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    possessionDate: Date,
    lockInEndDate: Date,
    renewalNoticeDate: Date,
    status: {
      type: String,
      enum: [
        "Draft",
        "Pending Signature",
        "Active",
        "Expired",
        "Terminated",
        "Renewed",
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

leaseSchema.index({ workspaceId: 1, leaseNumber: 1 }, { unique: true });
leaseSchema.index({ workspaceId: 1, client: 1, createdAt: -1 });
leaseSchema.index({ workspaceId: 1, status: 1, endDate: 1 });

leaseSchema.plugin(workspaceScopedPlugin);
const Lease = models.Lease || model<ILease>("Lease", leaseSchema);

export default Lease;
