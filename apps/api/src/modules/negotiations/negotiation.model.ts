import { Schema, model, models, Types } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type NegotiationStatus =
  | "Draft"
  | "Submitted"
  | "Countered"
  | "Accepted"
  | "Rejected"
  | "Withdrawn";

export type NegotiationParty =
  | "Tenant"
  | "Landlord"
  | "Tenant Representative"
  | "Property Representative";

export interface INegotiationTerms {
  monthlyRent: number;
  securityDeposit: number;
  maintenanceCharges: number;
  leaseDurationMonths: number;
  lockInPeriodMonths: number;
  rentFreePeriodMonths: number;
  rentEscalationPercentage: number;
  brokerageFee: number;
}

export interface INegotiationOffer {
  roundNumber: number;
  offerType: "Initial Offer" | "Counteroffer" | "Revision";
  submittedBy: NegotiationParty;
  terms: INegotiationTerms;
  notes?: string;
  submittedAt: Date;
}

export interface INegotiation {
  title: string;
  negotiationNumber: string;
  client: Types.ObjectId;
  engagement: Types.ObjectId;
  proposal: Types.ObjectId;
  status: NegotiationStatus;
  currentTerms: INegotiationTerms;
  offerHistory: INegotiationOffer[];
  outstandingPoints: string[];
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const termsSchema = new Schema<INegotiationTerms>(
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

const offerHistorySchema = new Schema<INegotiationOffer>(
  {
    roundNumber: { type: Number, required: true, min: 1 },
    offerType: {
      type: String,
      enum: ["Initial Offer", "Counteroffer", "Revision"],
      required: true,
    },
    submittedBy: {
      type: String,
      enum: [
        "Tenant",
        "Landlord",
        "Tenant Representative",
        "Property Representative",
      ],
      required: true,
    },
    terms: { type: termsSchema, required: true },
    notes: { type: String, trim: true, maxlength: 3000 },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const negotiationSchema = new Schema<INegotiation>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    negotiationNumber: {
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
    proposal: {
      type: Schema.Types.ObjectId,
      ref: "Proposal",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: [
        "Draft",
        "Submitted",
        "Countered",
        "Accepted",
        "Rejected",
        "Withdrawn",
      ],
      default: "Draft",
      index: true,
    },
    currentTerms: {
      type: termsSchema,
      required: true,
    },
    offerHistory: {
      type: [offerHistorySchema],
      default: [],
    },
    outstandingPoints: {
      type: [String],
      default: [],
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

negotiationSchema.index({ workspaceId: 1, negotiationNumber: 1 }, { unique: true });
negotiationSchema.index({ workspaceId: 1, client: 1, createdAt: -1 });
negotiationSchema.index({ workspaceId: 1, engagement: 1, status: 1 });

negotiationSchema.plugin(workspaceScopedPlugin);
const Negotiation =
  models.Negotiation ||
  model<INegotiation>("Negotiation", negotiationSchema);

export default Negotiation;
