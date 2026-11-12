import { z } from "zod";

const proposalFields = {
  title: z.string().trim().min(3).max(150),

  proposalNumber: z.string()
    .trim()
    .min(3)
    .max(50)
    .regex(/^[a-zA-Z0-9-]+$/, "Use letters, numbers and hyphens only"),

  client: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid client ID"),
  engagement: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid engagement ID"),
  requirement: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid requirement ID"),
  property: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid property ID"),

  monthlyRent: z.number().min(0),
  securityDeposit: z.number().min(0),
  maintenanceCharges: z.number().min(0),

  leaseDurationMonths: z.number().int().min(1).max(600),
  lockInPeriodMonths: z.number().int().min(0).max(600),
  rentFreePeriodMonths: z.number().int().min(0).max(600),

  rentEscalationPercentage: z.number().min(0).max(100),
  brokerageFee: z.number().min(0),

  validUntil: z.coerce.date(),

  status: z.enum([
    "Draft",
    "Sent",
    "Under Review",
    "Accepted",
    "Rejected",
    "Expired",
  ]),

  notes: z.string().trim().max(3000).optional(),
};

export const createProposalSchema = z.object({
  ...proposalFields,
  maintenanceCharges: proposalFields.maintenanceCharges.optional().default(0),
  rentFreePeriodMonths: proposalFields.rentFreePeriodMonths.optional().default(0),
  rentEscalationPercentage: proposalFields.rentEscalationPercentage.optional().default(0),
  brokerageFee: proposalFields.brokerageFee.optional().default(0),
  status: proposalFields.status.optional().default("Draft"),
}).refine(
  data =>
    data.lockInPeriodMonths <= data.leaseDurationMonths &&
    data.rentFreePeriodMonths <= data.leaseDurationMonths,
  {
    message: "Lock-in and rent-free periods cannot exceed lease duration",
    path: ["leaseDurationMonths"],
  }
);

export const updateProposalSchema = z.object({
  title: proposalFields.title.optional(),
  proposalNumber: proposalFields.proposalNumber.optional(),
  client: proposalFields.client.optional(),
  engagement: proposalFields.engagement.optional(),
  requirement: proposalFields.requirement.optional(),
  property: proposalFields.property.optional(),
  monthlyRent: proposalFields.monthlyRent.optional(),
  securityDeposit: proposalFields.securityDeposit.optional(),
  maintenanceCharges: proposalFields.maintenanceCharges.optional(),
  leaseDurationMonths: proposalFields.leaseDurationMonths.optional(),
  lockInPeriodMonths: proposalFields.lockInPeriodMonths.optional(),
  rentFreePeriodMonths: proposalFields.rentFreePeriodMonths.optional(),
  rentEscalationPercentage: proposalFields.rentEscalationPercentage.optional(),
  brokerageFee: proposalFields.brokerageFee.optional(),
  validUntil: proposalFields.validUntil.optional(),
  status: proposalFields.status.optional(),
  notes: proposalFields.notes,
}).refine(data => Object.keys(data).length > 0, {
  message: "At least one field must be provided",
});
