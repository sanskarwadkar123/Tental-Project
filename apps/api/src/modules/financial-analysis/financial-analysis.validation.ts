import { z } from "zod";

const financialAnalysisFields = {
  title: z.string().trim().min(3).max(150),

  client: z.string().regex(/^[a-fA-F0-9]{24}$/),
  engagement: z.string().regex(/^[a-fA-F0-9]{24}$/),
  requirement: z.string().regex(/^[a-fA-F0-9]{24}$/),

  properties: z.array(
    z.string().regex(/^[a-fA-F0-9]{24}$/)
  ).min(1).max(20),

  leaseDurationMonths: z.number().int().min(1).max(600),
  lockInPeriodMonths: z.number().int().min(0).max(600),
  rentFreePeriodMonths: z.number().int().min(0).max(600),

  rentEscalationPercentage: z.number().min(0).max(100),
  escalationFrequencyMonths: z.number().int().min(1).max(600),

  brokerageFee: z.number().min(0),
  additionalOneTimeCharges: z.number().min(0),

  status: z.enum(["Draft", "Completed", "Archived"]),
  notes: z.string().trim().max(3000).optional(),
};

export const createFinancialAnalysisSchema = z.object({
  ...financialAnalysisFields,

  rentFreePeriodMonths:
    financialAnalysisFields.rentFreePeriodMonths.optional().default(0),

  rentEscalationPercentage:
    financialAnalysisFields.rentEscalationPercentage.optional().default(0),

  escalationFrequencyMonths:
    financialAnalysisFields.escalationFrequencyMonths.optional().default(12),

  brokerageFee:
    financialAnalysisFields.brokerageFee.optional().default(0),

  additionalOneTimeCharges:
    financialAnalysisFields.additionalOneTimeCharges.optional().default(0),

  status:
    financialAnalysisFields.status.optional().default("Draft"),
}).refine(
  (data) =>
    data.lockInPeriodMonths <= data.leaseDurationMonths &&
    data.rentFreePeriodMonths <= data.leaseDurationMonths,
  {
    message: "Lock-in and rent-free periods cannot exceed lease duration",
    path: ["leaseDurationMonths"],
  }
);

export const updateFinancialAnalysisSchema = z.object({
  title: financialAnalysisFields.title.optional(),
  client: financialAnalysisFields.client.optional(),
  engagement: financialAnalysisFields.engagement.optional(),
  requirement: financialAnalysisFields.requirement.optional(),
  properties: financialAnalysisFields.properties.optional(),
  leaseDurationMonths: financialAnalysisFields.leaseDurationMonths.optional(),
  lockInPeriodMonths: financialAnalysisFields.lockInPeriodMonths.optional(),
  rentFreePeriodMonths: financialAnalysisFields.rentFreePeriodMonths.optional(),
  rentEscalationPercentage: financialAnalysisFields.rentEscalationPercentage.optional(),
  escalationFrequencyMonths: financialAnalysisFields.escalationFrequencyMonths.optional(),
  brokerageFee: financialAnalysisFields.brokerageFee.optional(),
  additionalOneTimeCharges: financialAnalysisFields.additionalOneTimeCharges.optional(),
  status: financialAnalysisFields.status.optional(),
  notes: financialAnalysisFields.notes,
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" }
);
