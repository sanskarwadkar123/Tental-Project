import { z } from "zod";

const siteVisitFields = {
  property: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid property ID"),

  requirement: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid requirement ID"),

  client: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid client ID"),

  engagement: z.string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid engagement ID"),

  assignedConsultant: z.string()
    .trim()
    .min(2, "Consultant name must contain at least 2 characters")
    .max(100),

  visitDate: z.coerce.date(),

  startTime: z.string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must use HH:mm format"),

  durationMinutes: z.coerce.number()
    .int("Duration must be a whole number")
    .min(15, "Visit must be at least 15 minutes")
    .max(480, "Visit cannot exceed 8 hours")
    .default(60),

  status: z.enum([
    "Scheduled",
    "Completed",
    "Cancelled",
  ]).optional().default("Scheduled"),

  clientFeedback: z.string()
    .trim()
    .max(2000)
    .optional(),

  internalNotes: z.string()
    .trim()
    .max(2000)
    .optional(),
};

export const createSiteVisitSchema = z.object(siteVisitFields);

export const updateSiteVisitSchema = z.object({
  property: siteVisitFields.property.optional(),
  requirement: siteVisitFields.requirement.optional(),
  client: siteVisitFields.client.optional(),
  engagement: siteVisitFields.engagement.optional(),
  assignedConsultant: siteVisitFields.assignedConsultant.optional(),
  visitDate: siteVisitFields.visitDate.optional(),
  startTime: siteVisitFields.startTime.optional(),
  durationMinutes: siteVisitFields.durationMinutes.optional(),
  status: z.enum([
    "Scheduled",
    "Completed",
    "Cancelled",
  ]).optional(),
  clientFeedback: siteVisitFields.clientFeedback,
  internalNotes: siteVisitFields.internalNotes,
}).refine(data => Object.keys(data).length > 0, {
  message: "At least one field must be provided",
});
