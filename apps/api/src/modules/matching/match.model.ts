import { Schema, model, models } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type MatchStatus =
  | "Suggested"
  | "Shortlisted"
  | "Rejected"
  | "Site Visit Planned";

export interface IMatch {
  requirement: Schema.Types.ObjectId;
  property: Schema.Types.ObjectId;

  matchScore: number;

  scoreBreakdown: {
    location: number;
    propertyType: number;
    area: number;
    budget: number;
  };

  matchNotes?: string;
  status: MatchStatus;

  createdAt: Date;
  updatedAt: Date;
}

const matchSchema = new Schema<IMatch>(
  {
    requirement: {
      type: Schema.Types.ObjectId,
      ref: "Requirement",
      required: true,
    },

    property: {
      type: Schema.Types.ObjectId,
      ref: "Property",
      required: true,
    },

    matchScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },

    scoreBreakdown: {
      location: { type: Number, required: true, min: 0, max: 100 },
      propertyType: { type: Number, required: true, min: 0, max: 100 },
      area: { type: Number, required: true, min: 0, max: 100 },
      budget: { type: Number, required: true, min: 0, max: 100 },
    },

    matchNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },

    status: {
      type: String,
      enum: ["Suggested", "Shortlisted", "Rejected", "Site Visit Planned"],
      default: "Suggested",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

matchSchema.index(
  { requirement: 1, property: 1 },
  { unique: true }
);

matchSchema.index({ workspaceId: 1, requirement: 1, status: 1 });
matchSchema.index({ workspaceId: 1, matchScore: -1 });

matchSchema.plugin(workspaceScopedPlugin);
const Match = models.Match || model<IMatch>("Match", matchSchema);

export default Match;
