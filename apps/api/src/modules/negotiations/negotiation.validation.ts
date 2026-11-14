import { z } from "zod";

const objectIdSchema = z.string().regex(
  /^[a-fA-F0-9]{24}$/,
  "Invalid MongoDB ID"
);

const negotiationTermsSchema = z.object({
  monthlyRent: z.number().min(0),
  securityDeposit: z.number().min(0),
  maintenanceCharges: z.number().min(0).default(0),
  leaseDurationMonths: z.number().int().min(1).max(600),
  lockInPeriodMonths: z.number().int().min(0).max(600),
  rentFreePeriodMonths: z.number().int().min(0).max(600),
  rentEscalationPercentage: z.number().min(0).max(100),
  brokerageFee: z.number().min(0).default(0),
}).refine(
  data =>
    data.lockInPeriodMonths <= data.leaseDurationMonths &&
    data.rentFreePeriodMonths <= data.leaseDurationMonths,
  {
    message: "Lock-in and rent-free periods cannot exceed lease duration",
    path: ["leaseDurationMonths"],
  }
);

const negotiationFields = {
  title: z.string().trim().min(3).max(150),

  negotiationNumber: z.string()
    .trim()
    .min(3)
    .max(50)
    .regex(/^[a-zA-Z0-9-]+$/, "Use letters, numbers and hyphens only"),

  client: objectIdSchema,
  engagement: objectIdSchema,
  proposal: objectIdSchema,

  status: z.enum([
    "Draft",
    "Submitted",
    "Countered",
    "Accepted",
    "Rejected",
    "Withdrawn",
  ]),

  currentTerms: negotiationTermsSchema,

  outstandingPoints: z.array(
    z.string().trim().min(1).max(500)
  ).max(50),

  notes: z.string().trim().max(3000).optional(),
};

export const createNegotiationSchema = z.object({
  ...negotiationFields,
  status: negotiationFields.status.optional().default("Draft"),
  outstandingPoints: negotiationFields.outstandingPoints.optional().default([]),
});

export const updateNegotiationSchema = z.object({
  title: negotiationFields.title.optional(),
  negotiationNumber: negotiationFields.negotiationNumber.optional(),
  status: negotiationFields.status.optional(),
  currentTerms: negotiationFields.currentTerms.optional(),
  outstandingPoints: negotiationFields.outstandingPoints.optional(),
  notes: negotiationFields.notes,
}).refine(data => Object.keys(data).length > 0, {
  message: "At least one field must be provided",
});

export const addNegotiationOfferSchema = z.object({
  offerType: z.enum([
    "Initial Offer",
    "Counteroffer",
    "Revision",
  ]),

  submittedBy: z.enum([
    "Tenant",
    "Landlord",
    "Tenant Representative",
    "Property Representative",
  ]),

  terms: negotiationTermsSchema,

  notes: z.string().trim().max(3000).optional(),
});
