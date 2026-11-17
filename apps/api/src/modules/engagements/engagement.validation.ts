import { z } from "zod";

const objectIdSchema = z.string().regex(
  /^[a-fA-F0-9]{24}$/,
  "Invalid ID"
);

const engagementFields = {
  title: z.string()
    .trim()
    .min(2, "Title must contain at least 2 characters")
    .max(150),

  client: objectIdSchema,

  engagementType: z.enum([
    "Office Leasing",
    "Lease Renewal",
    "Relocation",
    "Sublease",
  ]),

  assignedConsultant: objectIdSchema.nullable().optional(),

  startDate: z.coerce.date({
    error: "A valid start date is required",
  }),

  targetDate: z.coerce.date().optional(),

  status: z.enum([
    "Draft",
    "Active",
    "On Hold",
    "Completed",
    "Cancelled",
  ]).optional().default("Draft"),

  notes: z.string()
    .trim()
    .max(2000)
    .optional(),
};

export const createEngagementSchema = z.object(engagementFields)
  .refine(
    data => !data.targetDate || data.targetDate >= data.startDate,
    {
      message: "Target date cannot be earlier than start date",
      path: ["targetDate"],
    }
  );

export const updateEngagementSchema = z.object({
  title: engagementFields.title.optional(),
  client: engagementFields.client.optional(),
  engagementType: engagementFields.engagementType.optional(),
  assignedConsultant: engagementFields.assignedConsultant,
  startDate: engagementFields.startDate.optional(),
  targetDate: engagementFields.targetDate,
  status: engagementFields.status,
  notes: engagementFields.notes,
}).refine(data => Object.keys(data).length > 0, {
  message: "At least one field must be provided",
}).refine(
  data => !data.startDate || !data.targetDate || data.targetDate >= data.startDate,
  {
    message: "Target date cannot be earlier than start date",
    path: ["targetDate"],
  }
);