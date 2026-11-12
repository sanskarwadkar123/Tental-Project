import { z } from "zod";

const propertyTypes = [
  "Office",
  "Retail",
  "Industrial",
  "Coworking",
  "Other",
] as const;

const propertyStatuses = [
  "Available",
  "Under Negotiation",
  "Leased",
  "Unavailable",
] as const;

const furnishingStatuses = [
  "Fully Furnished",
  "Semi Furnished",
  "Unfurnished",
] as const;

const propertyFields = {
  propertyName: z.string().trim().min(2).max(150),
  propertyType: z.enum(propertyTypes),
  description: z.string().trim().max(2000).optional(),

  address: z.string().trim().min(5).max(300),
  locality: z.string().trim().min(2).max(150),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: z.string().regex(/^\d{6}$/, "Enter a valid 6-digit PIN code"),

  carpetArea: z.coerce.number().positive(),
  builtUpArea: z.coerce.number().positive().optional(),
  chargeableArea: z.coerce.number().positive().optional(),

  rentPerSqFt: z.coerce.number().min(0).optional(),
  monthlyRent: z.coerce.number().min(0),
  securityDeposit: z.coerce.number().min(0).optional(),
  maintenanceCharges: z.coerce.number().min(0).optional(),

  totalFloors: z.coerce.number().int().positive().optional(),
  availableFloor: z.coerce.number().int().min(0).optional(),
  parkingSpaces: z.coerce.number().int().min(0).optional(),

  furnishingStatus: z.enum(furnishingStatuses).optional(),

  amenities: z.array(z.string().trim().min(1).max(100)).optional(),

  status: z.enum(propertyStatuses).optional().default("Available"),

  landlordName: z.string().trim().min(2).max(150),
  landlordPhone: z.string()
    .trim()
    .regex(/^(?:\+91[- ]?)?[6-9]\d{9}$/, "Enter a valid Indian mobile number"),
  landlordEmail: z.string().trim().email().max(254).optional(),

  assignedConsultant: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(2000).optional(),
};

export const createPropertySchema = z.object(propertyFields)
  .refine(
    data =>
      data.builtUpArea === undefined ||
      data.builtUpArea >= data.carpetArea,
    {
      message: "Built-up area cannot be smaller than carpet area",
      path: ["builtUpArea"],
    }
  )
  .refine(
    data =>
      data.chargeableArea === undefined ||
      data.chargeableArea >= data.carpetArea,
    {
      message: "Chargeable area cannot be smaller than carpet area",
      path: ["chargeableArea"],
    }
  )
  .refine(
    data =>
      data.totalFloors === undefined ||
      data.availableFloor === undefined ||
      data.availableFloor <= data.totalFloors,
    {
      message: "Available floor cannot exceed total floors",
      path: ["availableFloor"],
    }
  );

export const updatePropertySchema = z.object({
  propertyName: propertyFields.propertyName.optional(),
  propertyType: propertyFields.propertyType.optional(),
  description: propertyFields.description,

  address: propertyFields.address.optional(),
  locality: propertyFields.locality.optional(),
  city: propertyFields.city.optional(),
  state: propertyFields.state.optional(),
  pincode: propertyFields.pincode.optional(),

  carpetArea: propertyFields.carpetArea.optional(),
  builtUpArea: propertyFields.builtUpArea,
  chargeableArea: propertyFields.chargeableArea,

  rentPerSqFt: propertyFields.rentPerSqFt,
  monthlyRent: propertyFields.monthlyRent.optional(),
  securityDeposit: propertyFields.securityDeposit,
  maintenanceCharges: propertyFields.maintenanceCharges,

  totalFloors: propertyFields.totalFloors,
  availableFloor: propertyFields.availableFloor,
  parkingSpaces: propertyFields.parkingSpaces,

  furnishingStatus: propertyFields.furnishingStatus,
  amenities: propertyFields.amenities,

  status: z.enum(propertyStatuses).optional(),

  landlordName: propertyFields.landlordName.optional(),
  landlordPhone: propertyFields.landlordPhone.optional(),
  landlordEmail: propertyFields.landlordEmail,

  assignedConsultant: propertyFields.assignedConsultant,
  notes: propertyFields.notes,
}).refine(data => Object.keys(data).length > 0, {
  message: "At least one field must be provided",
});
