import { Schema, model, models } from "mongoose";
import { workspaceScopedPlugin } from "../workspaces/workspace-context";

export type PropertyType =
  | "Office"
  | "Retail"
  | "Industrial"
  | "Coworking"
  | "Other";

export type PropertyStatus =
  | "Available"
  | "Under Negotiation"
  | "Leased"
  | "Unavailable";

export type FurnishingStatus =
  | "Fully Furnished"
  | "Semi Furnished"
  | "Unfurnished";

export interface IProperty {
  propertyName: string;
  propertyType: PropertyType;
  description?: string;

  address: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;

  carpetArea: number;
  builtUpArea?: number;
  chargeableArea?: number;

  rentPerSqFt?: number;
  monthlyRent: number;
  securityDeposit?: number;
  maintenanceCharges?: number;

  totalFloors?: number;
  availableFloor?: number;
  parkingSpaces?: number;
  furnishingStatus: FurnishingStatus;

  amenities: string[];

  status: PropertyStatus;

  landlordName: string;
  landlordPhone: string;
  landlordEmail?: string;

  assignedConsultant?: string;
  notes?: string;

  createdAt: Date;
  updatedAt: Date;
}

const propertySchema = new Schema<IProperty>(
  {
    propertyName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    propertyType: {
      type: String,
      enum: ["Office", "Retail", "Industrial", "Coworking", "Other"],
      required: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },

    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    locality: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true,
    },
    state: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    pincode: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{6}$/,
    },

    carpetArea: {
      type: Number,
      required: true,
      min: 1,
    },
    builtUpArea: { type: Number, min: 1 },
    chargeableArea: { type: Number, min: 1 },

    rentPerSqFt: { type: Number, min: 0 },
    monthlyRent: {
      type: Number,
      required: true,
      min: 0,
    },
    securityDeposit: { type: Number, min: 0 },
    maintenanceCharges: { type: Number, min: 0 },

    totalFloors: { type: Number, min: 1 },
    availableFloor: { type: Number, min: 0 },
    parkingSpaces: { type: Number, min: 0, default: 0 },
    furnishingStatus: {
      type: String,
      enum: ["Fully Furnished", "Semi Furnished", "Unfurnished"],
      default: "Unfurnished",
    },

    amenities: {
      type: [String],
      default: [],
    },

    status: {
      type: String,
      enum: ["Available", "Under Negotiation", "Leased", "Unavailable"],
      default: "Available",
      index: true,
    },

    landlordName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    landlordPhone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },
    landlordEmail: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },

    assignedConsultant: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

propertySchema.index({ city: 1, propertyType: 1, status: 1 });
propertySchema.index({ propertyName: "text", locality: "text", city: "text" });

propertySchema.plugin(workspaceScopedPlugin);
const Property =
  models.Property || model<IProperty>("Property", propertySchema);

export default Property;
