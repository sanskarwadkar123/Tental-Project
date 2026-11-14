import { z } from "zod";

const objectIdSchema = z.string().regex(
  /^[0-9a-fA-F]{24}$/,
  "Invalid MongoDB ID"
);

export const leaseTermsSchema = z.object({
  monthlyRent: z.number().min(0),
  securityDeposit: z.number().min(0),
  maintenanceCharges: z.number().min(0).default(0),
  leaseDurationMonths: z.number().int().min(1).max(600),
  lockInPeriodMonths: z.number().int().min(0).max(600),
  rentFreePeriodMonths: z.number().int().min(0).max(600).default(0),
  rentEscalationPercentage: z.number().min(0).max(100).default(0),
  brokerageFee: z.number().min(0).default(0),
}).refine(
  (terms) =>
    terms.lockInPeriodMonths <= terms.leaseDurationMonths &&
    terms.rentFreePeriodMonths <= terms.leaseDurationMonths,
  {
    message: "Lock-in and rent-free periods cannot exceed lease duration.",
  }
);

export const createLeaseSchema = z.object({
  title: z.string().trim().min(3).max(150),
  leaseNumber: z.string().trim().min(3).max(50)
    .regex(/^[a-zA-Z0-9-]+$/),
  negotiation: objectIdSchema,
  startDate: z.coerce.date(),
  possessionDate: z.coerce.date().optional(),
  renewalNoticeDate: z.coerce.date().optional(),
  status: z.enum([
    "Draft",
    "Pending Signature",
    "Active",
    "Expired",
    "Terminated",
    "Renewed",
  ]).optional(),
  notes: z.string().trim().max(3000).optional(),
});

export const updateLeaseSchema = z.object({
  title: z.string().trim().min(3).max(150).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  possessionDate: z.coerce.date().optional(),
  lockInEndDate: z.coerce.date().optional(),
  renewalNoticeDate: z.coerce.date().optional(),
  finalTerms: leaseTermsSchema.optional(),
  status: z.enum([
    "Draft",
    "Pending Signature",
    "Active",
    "Expired",
    "Terminated",
    "Renewed",
  ]).optional(),
  notes: z.string().trim().max(3000).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided." }
);
